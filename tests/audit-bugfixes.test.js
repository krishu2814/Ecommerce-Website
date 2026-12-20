const { describe, it } = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

const UserService = require('../services/Auth-Service/src/services/user-service');
const UserController = require('../services/Auth-Service/src/controllers/user-controller');
const CartMiddleware = require('../services/Cart-Service/src/middleware/cart-middleware');
const ReturnService = require('../services/Refund-Service/src/service/return-service');
const ReviewService = require('../services/Review-Service/src/service/review-service');
const SupportRefundAgent = require('../services/AI-Service/src/agent/support-refund-agent');
const AIController = require('../services/AI-Service/src/controller/ai-controller');

describe('Full Audit Regression Test Suite (12 Fixed Bugs)', () => {
  it('blocks self-registration as admin in Auth-Service signUp', async () => {
    const svc = new UserService();
    svc.userRepository = { findUserByEmail: async () => null };
    await assert.rejects(
      () => svc.signUp({ email: 'evil@test.com', password: 'Password123!', role: 'admin' }),
      (err) => err.statusCode === 403 && /admin/i.test(err.message)
    );
  });

  it('blocks IDOR updateUser/deleteUser and role mass-assignment in Auth-Service', async () => {
    const ctrl = new UserController();
    let passedErr = null;
    await ctrl.updateUser(
      { params: { id: 'victim_1' }, body: { role: 'admin' }, user: { id: 'attacker_2', role: 'customer' } },
      {},
      (e) => (passedErr = e)
    );
    assert.strictEqual(passedErr.statusCode, 403);

    let delErr = null;
    await ctrl.deleteUser(
      { params: { id: 'victim_1' }, user: { id: 'attacker_2', role: 'customer' } },
      {},
      (e) => (delErr = e)
    );
    assert.strictEqual(delErr.statusCode, 403);

    const svc = new UserService();
    let updatedPayload = null;
    svc.userRepository = {
      updateUser: async (_id, payload) => {
        updatedPayload = payload;
        return payload;
      },
    };
    await svc.updateUser('user_1', { name: 'New Name', role: 'admin', password: 'raw' }, { role: 'customer' });
    assert.deepStrictEqual(updatedPayload, { name: 'New Name' });
  });

  it('enforces requireRole("admin") on Inventory-Service routes', async () => {
    const { AuthenticUser, requireRole } = await import(
      '../services/Inventory-Service/src/middleware/authentication.js'
    );
    const { env } = await import('../services/Inventory-Service/src/config/serverConfig.js');
    const token = jwt.sign({ id: 'cust_1', role: 'customer' }, env.SECRET_TOKEN || 'ecommerce_jwt_secret_dev_key');
    const req = { headers: { authorization: `Bearer ${token}` } };
    let authPassed = false;
    AuthenticUser(req, { status: () => ({ json: () => {} }) }, () => (authPassed = true));
    assert.strictEqual(authPassed, true);

    let roleCode = null;
    requireRole('admin')(
      req,
      { status: (c) => { roleCode = c; return { json: () => {} }; } },
      () => {}
    );
    assert.strictEqual(roleCode, 403);
  });

  it('enforces requireRole("admin") in Cart-Service middleware', () => {
    let statusCode = null;
    CartMiddleware.requireRole('admin')(
      { user: { id: 'cust_1', role: 'customer' } },
      { status: (c) => { statusCode = c; return { json: () => {} }; } },
      () => {}
    );
    assert.strictEqual(statusCode, 403);
  });

  it('persists originalPaymentId on escalated Return and passes it during HITL approve', async () => {
    let savedDoc = null;
    let refundedWithId = null;
    const svc = new ReturnService({
      returnRepository: {
        getReturnByIdempotencyKey: async () => null,
        getReturnsByOrderId: async () => [],
        getRecentAutoRefundCount: async () => 0,
        createReturn: async (doc) => {
          savedDoc = { _id: 'ret_esc', ...doc, save: async function () { return this; } };
          return savedDoc;
        },
        getReturnById: async () => savedDoc,
      },
      orderClient: {
        getOrder: async () => ({
          _id: 'ord_big',
          userId: 'user_1',
          orderStatus: 'DELIVERED',
          paymentStatus: 'SUCCESS',
          currency: 'INR',
          originalAmount: 1500,
          totalAmount: 1500,
          deliveredAt: new Date(Date.now() - 86400000),
          items: [{ productId: 'p1', name: 'Headphones', price: 1500, quantity: 1 }],
        }),
      },
      paymentClient: {
        getPaymentByOrderId: async () => ({
          status: 'SUCCESS',
          paymentMethod: 'CARD',
          gateway: 'STRIPE',
          gatewayPaymentId: 'pi_real_12345',
          currency: 'INR',
        }),
      },
      productClient: {
        getProduct: async () => ({ _id: 'p1', category: 'electronics', isReturnable: true, finalSale: false, returnWindowDays: 7 }),
      },
      paymentGateway: {
        processRefund: async ({ originalPaymentId }) => {
          refundedWithId = originalPaymentId;
          return { success: true, gateway: 'Stripe', refundTransactionId: 're_123' };
        },
      },
      eventPublisher: async () => {},
    });

    const evalRes = await svc.evaluateAndSubmitAgentRefund(
      'user_1',
      { orderId: 'ord_big', reason: 'Damaged speaker', reasonCategory: 'DAMAGED' },
      'Bearer tok'
    );
    assert.strictEqual(evalRes.decision, 'ESCALATED_TO_HUMAN');
    assert.strictEqual(savedDoc.originalPaymentId, 'pi_real_12345');

    await svc.approveReviewTicket('ret_esc', { email: 'admin@store.com' }, {});
    assert.strictEqual(refundedWithId, 'pi_real_12345');
  });

  it('throws Forbidden message (403) when non-owner deletes a review', async () => {
    const svc = new ReviewService();
    svc.reviewRepository = {
      findReviewById: async () => ({ _id: 'rev_1', userId: 'owner_1', productId: 'p1' }),
    };
    await assert.rejects(
      () => svc.deleteReview('rev_1', 'attacker_2', 'customer'),
      /^Error: Forbidden:/
    );
  });

  it('creates missing session before appending messages in offline SupportRefundAgent mode', async () => {
    let created = false;
    let appended = 0;
    const agent = new SupportRefundAgent({
      llmProvider: { apiKey: '', model: 'offline' },
      sessionRepo: {
        findBySessionId: async () => (created ? { sessionId: 's1', messages: [] } : null),
        createSession: async () => {
          created = true;
          return { sessionId: 's1', messages: [] };
        },
        appendMessages: async (_sid, _uid, msgs) => {
          if (!created) return null;
          appended += msgs.length;
        },
      },
      decisionLogRepo: { createLog: async () => {} },
    });

    await agent.processSupportMessage({
      message: 'What is the refund window for damaged items under 500?',
      sessionId: 's1',
      userContext: { userId: 'user_1', token: 'tok' },
      persistSession: true,
      persistAuditLog: false,
    });
    assert.strictEqual(created, true);
    assert.strictEqual(appended, 2);
  });

  it('reads req.user.userId in AIController session handlers', async () => {
    const ctrl = new AIController();
    let capturedUserId = null;
    ctrl.shoppingAgent = {
      getUserSessions: async (uid) => {
        capturedUserId = uid;
        return [];
      },
    };
    await ctrl.getUserSessions(
      { user: { userId: 'uid_only_claim' }, headers: {}, query: {} },
      { status: () => ({ json: () => {} }) },
      () => {}
    );
    assert.strictEqual(capturedUserId, 'uid_only_claim');
  });
});
