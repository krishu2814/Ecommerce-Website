const { describe, it } = require('node:test');
const assert = require('node:assert');
const { runPolicyEvals, runRagEvals, runEndToEndAgentEval } = require('../evals/run-support-eval');
const ReturnService = require('../services/Refund-Service/src/service/return-service');
const SupportRefundAgent = require('../services/AI-Service/src/agent/support-refund-agent');
const PolicyRAG = require('../services/AI-Service/src/rag/policy-rag');
const SupportToolExecutor = require('../services/AI-Service/src/tools/support-tool-executor');

describe('Policy-Grounded Support & Refund Agent Suite', () => {
  it('achieves 100% guardrail block rate and 0 false auto-approvals across 20 deterministic policy cases', () => {
    const res = runPolicyEvals();
    assert.strictEqual(res.failures.length, 0, JSON.stringify(res.failures));
    assert.strictEqual(res.falseAutoApprovals, 0);
    assert.strictEqual(res.guardrailBlockRate, 1);
  });

  it('achieves >= 90% Recall@3 on versioned return policy RAG and strips hallucinated policy IDs', () => {
    const res = runRagEvals();
    assert.ok(res.recallAt3 >= 0.9, `Expected >= 0.9 recall, got ${res.recallAt3}: ${JSON.stringify(res.misses)}`);
    assert.strictEqual(res.hallucinationStripped, true);
  });

  it('passes end-to-end agent pipeline (coupon proration, prompt injection, IDOR, PII redaction)', async () => {
    const res = await runEndToEndAgentEval();
    assert.strictEqual(res.passed, res.total);
    assert.ok(res.eventsEmitted.includes('REFUND_PROCESSED'));
    assert.ok(res.eventsEmitted.includes('REFUND_ESCALATED'));
  });

  it('blocks unauthenticated callers inside SupportRefundAgent', async () => {
    const agent = new SupportRefundAgent({
      llmProvider: { apiKey: '', model: 'offline' },
      sessionRepo: { appendMessages: async () => {} },
      decisionLogRepo: { createLog: async () => {} },
    });
    const res = await agent.processSupportMessage({
      message: 'Refund my order',
      userContext: { userId: 'anonymous_user', token: null },
      persistSession: false,
      persistAuditLog: false,
    });
    assert.strictEqual(res.model, 'auth-guard');
    assert.strictEqual(res.toolsUsed.length, 0);
  });

  it('strips spoofed refundAmount and unretrieved citations in SupportToolExecutor', async () => {
    let sentBody = null;
    const rag = new PolicyRAG();
    const state = {
      retrievedChunks: rag.search('under 500 7 days', { topK: 1 }),
      verifiedCitations: [],
      strippedInvalidIds: [],
    };
    const executor = new SupportToolExecutor({
      policyRAG: rag,
      httpClient: {
        post: async (_url, body) => {
          sentBody = body;
          return {
            data: {
              data: {
                decision: 'ESCALATED_TO_HUMAN',
                verdict: { reasonCode: 'AMOUNT_WITHIN_AUTO_LIMIT', summary: 'Escalated', ruleEvaluations: [] },
                returnRecord: { _id: 'ret_99', originalAmount: 2000, currency: 'INR' },
              },
            },
          };
        },
      },
    });

    const out = await executor.submitRefundDecisionRequest(
      {
        orderId: 'ord_99',
        refundAmount: 100, // spoofed — must be dropped!
        amount: 100,
        currency: 'USD',
        userId: 'other_user',
        reason: 'Broken',
        reasonCategory: 'DAMAGED',
        citedPolicyIds: ['POL-RET-001', 'POL-FAKE-999'],
        draftSummary: '<b>Test</b> summary',
      },
      { token: 'tok', userId: 'user_1', sessionId: 'sess_1' },
      state
    );

    assert.strictEqual('refundAmount' in sentBody, false);
    assert.strictEqual('amount' in sentBody, false);
    assert.strictEqual('currency' in sentBody, false);
    assert.strictEqual('userId' in sentBody, false);
    assert.strictEqual(sentBody.aiSummary.draftSummary, 'Test summary');
    assert.deepStrictEqual(out.strippedInvalidCitations, ['POL-FAKE-999']);
  });

  it('fails safe to PENDING_HUMAN_REVIEW if payment gateway fails on AUTO_APPROVED refund', async () => {
    const events = [];
    let savedDoc = null;
    const svc = new ReturnService({
      returnRepository: {
        getReturnByIdempotencyKey: async () => null,
        getReturnsByOrderId: async () => [],
        getRecentAutoRefundCount: async () => 0,
        createReturn: async (doc) => {
          savedDoc = { _id: 'ret_fail_gw', ...doc };
          return savedDoc;
        },
      },
      orderClient: {
        getOrder: async () => ({
          _id: 'ord_gw',
          userId: 'user_1',
          orderStatus: 'DELIVERED',
          paymentStatus: 'SUCCESS',
          currency: 'INR',
          originalAmount: 300,
          totalAmount: 300,
          deliveredAt: new Date(Date.now() - 2 * 86400000),
          items: [{ productId: 'p1', name: 'Adapter', price: 300, quantity: 1 }],
        }),
      },
      paymentClient: {
        getPaymentByOrderId: async () => ({ status: 'SUCCESS', paymentMethod: 'CARD', gateway: 'STRIPE', currency: 'INR' }),
      },
      productClient: {
        getProduct: async () => ({ _id: 'p1', category: 'mobile-accessories', isReturnable: true, finalSale: false, returnWindowDays: 7 }),
      },
      paymentGateway: {
        processRefund: async () => {
          throw new Error('Stripe 502 Bad Gateway');
        },
      },
      eventPublisher: async (k, p) => events.push({ k, p }),
    });

    const out = await svc.evaluateAndSubmitAgentRefund(
      'user_1',
      { orderId: 'ord_gw', reason: 'Defective adapter', reasonCategory: 'DEFECTIVE' },
      'Bearer tok'
    );
    assert.strictEqual(out.decision, 'ESCALATED_TO_HUMAN');
    assert.strictEqual(savedDoc.status, 'PENDING_HUMAN_REVIEW');
    assert.strictEqual(events[0].k, 'REFUND_ESCALATED');
  });

  it('supports HITL admin approve and reject transitions', async () => {
    const events = [];
    const ticket = {
      _id: 'ret_hitl_1',
      orderId: 'ord_hitl_1',
      userId: 'user_1',
      status: 'PENDING_HUMAN_REVIEW',
      originalAmount: 1200,
      refundAmount: 0,
      currency: 'INR',
      paymentGateway: 'Stripe',
      save: async function () { return this; },
    };
    const svc = new ReturnService({
      returnRepository: { getReturnById: async () => ticket },
      paymentGateway: {
        processRefund: async ({ amount }) => ({ success: true, gateway: 'Stripe', refundTransactionId: `TXN_${amount}` }),
      },
      eventPublisher: async (k, p) => events.push({ k, p }),
    });

    const approved = await svc.approveReviewTicket('ret_hitl_1', { email: 'admin@store.com' }, { refundAmount: 800, resolutionNotes: 'Partial goodwill refund' });
    assert.strictEqual(approved.status, 'REFUND_PROCESSED');
    assert.strictEqual(approved.refundAmount, 800);
    assert.strictEqual(approved.refundType, 'PARTIAL');
    assert.strictEqual(approved.humanReview.status, 'APPROVED');
    assert.strictEqual(events[0].k, 'REFUND_PROCESSED');

    const rejectTicket = { ...ticket, status: 'PENDING_HUMAN_REVIEW', save: async function () { return this; } };
    svc.returnRepository = { getReturnById: async () => rejectTicket };
    const rejected = await svc.rejectReviewTicket('ret_hitl_2', { email: 'admin@store.com' }, { resolutionNotes: 'Outside policy' });
    assert.strictEqual(rejected.status, 'REJECTED');
    assert.strictEqual(rejected.humanReview.status, 'REJECTED');
    assert.strictEqual(events[1].k, 'REFUND_DENIED');
  });

  it('restocks non-damaged refunded items idempotently and skips damaged/defective items', async () => {
    const { processRefundRestockEvent } = await import('../services/Inventory-Service/src/consumer/refund-processed-consumer.js');
    const stock = { p1: { quantity: 10, processedRefundIds: [] } };
    const fakeRepo = {
      restockIfUnprocessed: async (pid, qty, key) => {
        const rec = stock[pid];
        if (!rec || rec.processedRefundIds.includes(key)) return null;
        rec.quantity += qty;
        rec.processedRefundIds.push(key);
        return rec;
      },
    };

    const damaged = await processRefundRestockEvent(
      { event: 'REFUND_PROCESSED', orderId: 'ord_1', returnId: 'ret_dmg', reasonCategory: 'DAMAGED', items: [{ productId: 'p1', quantity: 2 }] },
      fakeRepo
    );
    assert.strictEqual(damaged.skipped, true);
    assert.strictEqual(stock.p1.quantity, 10);

    const restocked = await processRefundRestockEvent(
      { event: 'REFUND_PROCESSED', orderId: 'ord_2', returnId: 'ret_good', reasonCategory: 'WRONG_ITEM', itemCondition: 'GOOD', items: [{ productId: 'p1', quantity: 2 }] },
      fakeRepo
    );
    assert.strictEqual(restocked.restocked, 2);
    assert.strictEqual(stock.p1.quantity, 12);

    // Replay must not double-restock
    const replay = await processRefundRestockEvent(
      { event: 'REFUND_PROCESSED', orderId: 'ord_2', returnId: 'ret_good', reasonCategory: 'WRONG_ITEM', itemCondition: 'GOOD', items: [{ productId: 'p1', quantity: 2 }] },
      fakeRepo
    );
    assert.strictEqual(replay.restocked, 0);
    assert.strictEqual(stock.p1.quantity, 12);
  });

  it('exposes Prometheus-format metrics on AI-Service and Refund-Service', () => {
    const aiMetrics = require('../services/AI-Service/src/utils/metrics');
    const refundMetrics = require('../services/Refund-Service/src/utils/metrics');
    aiMetrics.recordSupportDecision({ decision: 'AUTO_APPROVED', strippedCount: 1, latencyMs: 42 });
    refundMetrics.recordPolicyDecision('ESCALATED_TO_HUMAN');

    const aiOut = aiMetrics.renderPrometheusMetrics();
    const refOut = refundMetrics.renderPrometheusMetrics();
    assert.ok(aiOut.includes('support_agent_requests_total{decision="AUTO_APPROVED"}'));
    assert.ok(aiOut.includes('support_agent_stripped_citations_total'));
    assert.ok(refOut.includes('refund_policy_decisions_total{decision="ESCALATED_TO_HUMAN"}'));
  });
});
