import React, { useState, useEffect, useCallback, useId } from 'react';
import {
  RotateCcw,
  Tag,
  ShieldCheck,
  Check,
  X,
  RefreshCw,
  ShieldAlert,
  FileSearch,
  PackagePlus,
  Activity,
  DollarSign,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/currency';

const DashboardPage = () => {
  const { user } = useAuth();
  const { addToast } = useToast();

  const auditFilterId = useId();
  const auditOrderIdInput = useId();
  const prodNameId = useId();
  const prodPriceId = useId();
  const prodCatId = useId();
  const prodStockId = useId();
  const prodWindowId = useId();
  const prodDescId = useId();
  const prodImageId = useId();
  const prodReturnableId = useId();
  const couponCodeId = useId();
  const couponPctId = useId();
  const couponCapId = useId();

  const isAdmin = user?.role === 'admin';
  const [activeTab, setActiveTab] = useState(isAdmin ? 'review' : 'catalog-ops');

  // Health Telemetry
  const [aiHealth, setAiHealth] = useState(null);
  const [refundHealth, setRefundHealth] = useState(null);

  // Tab 1: Human-in-the-Loop Escalation Queue
  const [reviewQueue, setReviewQueue] = useState([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState({});

  // Tab 2: AI Support Agent Audit Logs
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [decisionFilter, setDecisionFilter] = useState('');
  const [orderFilter, setOrderFilter] = useState('');

  // Tab 3: Live RMA Warehouse Queue
  const [rmaQueue, setRmaQueue] = useState([]);
  const [rmaLoading, setRmaLoading] = useState(false);
  const [rmaError, setRmaError] = useState('');

  // Tab 4: Catalog & Coupons Ops
  const [activeCoupons, setActiveCoupons] = useState([]);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState(20);
  const [maxDiscount, setMaxDiscount] = useState(250);

  const [newProd, setNewProd] = useState({
    name: '',
    price: 399,
    category: 'Accessories',
    stock: 25,
    returnWindowDays: 7,
    isReturnable: true,
    imageUrl: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?auto=format&fit=crop&w=700&q=80',
    description: 'High-durability tech accessory published directly to Product-Service & synced to Inventory-Service.',
  });
  const [creatingProduct, setCreatingProduct] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/ai/health').catch(() => null),
      api.get('/returns/health').catch(() => null),
    ]).then(([aiRes, retRes]) => {
      if (aiRes?.data?.data) setAiHealth(aiRes.data.data);
      if (retRes?.data) setRefundHealth(retRes.data);
    });
  }, []);

  const fetchReviewQueue = useCallback(async () => {
    setQueueLoading(true);
    setQueueError('');
    try {
      const res = await api.get('/returns/review-queue');
      setReviewQueue(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      setQueueError(
        err?.response?.status === 403
          ? 'Admin role is required to view the Human-in-the-Loop escalation queue.'
          : err?.response?.data?.message || 'Unable to load review queue from Refund-Service.'
      );
      setReviewQueue([]);
    } finally {
      setQueueLoading(false);
    }
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    setAuditError('');
    try {
      const params = new URLSearchParams({ limit: '40' });
      if (decisionFilter) params.set('decision', decisionFilter);
      if (orderFilter.trim()) params.set('orderId', orderFilter.trim());
      const res = await api.get(`/ai/support/audit-logs?${params.toString()}`);
      setAuditLogs(Array.isArray(res.data?.data?.logs) ? res.data.data.logs : []);
    } catch (err) {
      setAuditError(
        err?.response?.status === 403
          ? 'Admin role is required to inspect PII-redacted AI decision audit logs.'
          : err?.response?.data?.message || 'Unable to fetch audit logs from AI-Service.'
      );
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
  }, [decisionFilter, orderFilter]);

  const fetchRmaQueue = useCallback(async () => {
    setRmaLoading(true);
    setRmaError('');
    try {
      const res = await api.get('/returns/all');
      setRmaQueue(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      setRmaError(
        err?.response?.status === 403
          ? 'Admin role is required to inspect all RMA returns.'
          : err?.response?.data?.message || 'Unable to load RMA tickets.'
      );
      setRmaQueue([]);
    } finally {
      setRmaLoading(false);
    }
  }, []);

  const fetchCoupons = useCallback(async () => {
    try {
      const res = await api.get('/coupons');
      setActiveCoupons(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setActiveCoupons([]);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'review') fetchReviewQueue();
    if (activeTab === 'audit') fetchAuditLogs();
    if (activeTab === 'rma') fetchRmaQueue();
    if (activeTab === 'catalog-ops') fetchCoupons();
  }, [activeTab, fetchReviewQueue, fetchAuditLogs, fetchRmaQueue, fetchCoupons]);

  const handleApproveTicket = async (ticketId) => {
    try {
      await api.post(`/returns/${ticketId}/approve`, {
        resolutionNotes: resolutionNotes[ticketId] || 'Approved after manual policy review',
      });
      setReviewQueue((prev) => prev.filter((t) => t._id !== ticketId));
      addToast('Escalated refund approved and payout initiated!', 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to approve refund ticket.', 'error');
    }
  };

  const handleRejectTicket = async (ticketId) => {
    try {
      await api.post(`/returns/${ticketId}/reject`, {
        resolutionNotes: resolutionNotes[ticketId] || 'Rejected after manual policy review',
      });
      setReviewQueue((prev) => prev.filter((t) => t._id !== ticketId));
      addToast('Escalated refund ticket rejected.', 'info');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to reject refund ticket.', 'error');
    }
  };

  const handleInspectReturn = async (returnId, passed) => {
    try {
      await api.post(`/returns/${returnId}/inspect`, {
        inspectorName: user?.name || 'Warehouse QA',
        itemCondition: passed ? 'GOOD' : 'DAMAGED',
        passed,
        notes: passed ? 'Verified item condition GOOD (eligible for restock)' : 'Marked DAMAGED (skip auto-restock)',
      });
      setRmaQueue((prev) =>
        prev.map((r) => (r._id === returnId ? { ...r, status: passed ? 'ITEM_INSPECTED' : 'REJECTED' } : r))
      );
      addToast(`Inspection recorded: ${passed ? 'PASSED' : 'REJECTED'}`, 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to record item inspection.', 'error');
    }
  };

  const handleIssueRefund = async (returnId, amount) => {
    try {
      await api.post(`/returns/${returnId}/refund`, {
        refundType: 'FULL',
        refundAmount: amount,
        paymentGateway: 'Original_Payment',
      });
      setRmaQueue((prev) => prev.map((r) => (r._id === returnId ? { ...r, status: 'REFUND_PROCESSED' } : r)));
      addToast(`Refund of ${formatCurrency(amount)} processed!`, 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to issue refund.', 'error');
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (!newProd.name.trim()) return;
    setCreatingProduct(true);
    try {
      const payload = {
        name: newProd.name.trim(),
        price: Number(newProd.price),
        category: newProd.category,
        stock: Number(newProd.stock),
        returnWindowDays: Number(newProd.returnWindowDays),
        isReturnable: Boolean(newProd.isReturnable),
        finalSale: !newProd.isReturnable,
        images: newProd.imageUrl.trim() ? [newProd.imageUrl.trim()] : [],
        description: newProd.description.trim(),
      };
      await api.post('/products', payload);
      addToast(`Product "${payload.name}" published and stock event emitted!`, 'success');
      setNewProd((prev) => ({ ...prev, name: '' }));
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to create product.', 'error');
    } finally {
      setCreatingProduct(false);
    }
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    if (!newCouponCode.trim()) return;

    const code = newCouponCode.toUpperCase().trim();
    const validUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    try {
      await api.post('/coupons', {
        code,
        discountType: 'PERCENTAGE',
        discountValue: Number(discountPercent),
        maxDiscountAmount: Number(maxDiscount),
        validUntil,
      });
      addToast(`Coupon ${code} created!`, 'success');
      setNewCouponCode('');
      fetchCoupons();
    } catch (err) {
      addToast(err?.response?.data?.message || 'Admin role required to create coupons.', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h1 style={{ fontSize: '1.75rem' }}>Operations &amp; AI Governance Console</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '4px' }}>
          Manage Human-in-the-Loop refund escalations, inspect PII-redacted agent decision logs, process warehouse RMA restocks, and publish products or coupons.
        </p>
      </div>

      {/* Live Telemetry Strip */}
      <div className="surface-card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 700, fontSize: '0.9rem' }}>
          <Activity size={18} color="var(--success)" aria-hidden="true" />
          <span>Distributed Control Plane</span>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <span className={`badge ${aiHealth ? 'badge-success' : 'badge-neutral'} mono`}>
            AI-Service: {aiHealth ? `${aiHealth.status} (${aiHealth.model})` : 'Checking'}
          </span>
          <span className={`badge ${refundHealth ? 'badge-success' : 'badge-neutral'} mono`}>
            Refund-Service: {refundHealth ? refundHealth.status : 'Checking'}
          </span>
          <span className="badge badge-info mono">HITL Pending: {reviewQueue.length}</span>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '10px', flexWrap: 'wrap' }}>
        {[
          { id: 'review', label: 'HITL Escalation Queue', icon: ShieldAlert },
          { id: 'audit', label: 'AI Decision Audit Logs', icon: FileSearch },
          { id: 'rma', label: 'Warehouse RMA Desk', icon: RotateCcw },
          { id: 'catalog-ops', label: 'Products & Coupons', icon: PackagePlus },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
            >
              <Icon size={15} aria-hidden="true" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: HITL Escalation Review Queue */}
      {activeTab === 'review' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem' }}>Human-in-the-Loop Refund Escalation Queue</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Tickets blocked from auto-payout (≥ ₹500, &gt; 7 days, COD, currency mismatch, velocity limit, or ambiguous intent).
              </p>
            </div>
            <button type="button" onClick={fetchReviewQueue} className="btn btn-secondary btn-sm" disabled={queueLoading}>
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </button>
          </div>

          {queueLoading ? (
            <div className="surface-card" style={{ padding: '20px', color: 'var(--text-secondary)' }}>Loading queue...</div>
          ) : queueError ? (
            <div className="surface-card" style={{ padding: '18px', borderLeft: '4px solid var(--danger)' }}>{queueError}</div>
          ) : reviewQueue.length === 0 ? (
            <div className="surface-card" style={{ padding: '24px', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)' }}>
              <ShieldCheck size={18} color="var(--success)" aria-hidden="true" />
              <span>Zero escalated tickets awaiting manual review right now.</span>
            </div>
          ) : (
            reviewQueue.map((ticket) => (
              <article key={ticket._id} className="surface-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', fontWeight: 700 }}>{ticket._id}</span>
                      <span className="badge badge-info mono">{ticket.policyDecision?.reasonCode || 'ESCALATED'}</span>
                      <span className="badge badge-warning">{ticket.reasonCategory || 'OTHER'}</span>
                    </div>
                    <div className="mono" style={{ fontWeight: 700, marginTop: '6px' }}>
                      Order {ticket.orderId} · {formatCurrency(ticket.originalAmount, ticket.currency)}
                    </div>
                  </div>
                </div>

                <div style={{ background: 'var(--bg-tertiary)', padding: '12px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.85rem' }}>
                  <strong>Pre-Drafted AI Summary:</strong>{' '}
                  {ticket.aiSummary?.draftSummary || ticket.policyDecision?.summary || ticket.reason}
                </div>

                {ticket.policyDecision?.citations?.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {ticket.policyDecision.citations.map((c, idx) => (
                      <span key={idx} className="badge badge-info mono">{c.policyId}</span>
                    ))}
                  </div>
                )}

                {ticket.policyDecision?.ruleEvaluations?.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {ticket.policyDecision.ruleEvaluations.map((r, idx) => (
                      <span key={idx} className={`badge ${r.passed ? 'badge-success' : 'badge-warning'} mono`} style={{ textTransform: 'none' }} title={r.detail}>
                        {r.passed ? 'PASS' : r.severity}: {r.rule}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Reviewer resolution notes..."
                    aria-label={`Resolution notes for ${ticket._id}`}
                    className="input-field"
                    style={{ flex: 1, minWidth: '220px', minHeight: '36px' }}
                    value={resolutionNotes[ticket._id] || ''}
                    onChange={(e) => setResolutionNotes((prev) => ({ ...prev, [ticket._id]: e.target.value }))}
                  />
                  <button type="button" onClick={() => handleApproveTicket(ticket._id)} className="btn btn-primary btn-sm">
                    <Check size={14} aria-hidden="true" /> Approve {formatCurrency(ticket.originalAmount, ticket.currency)}
                  </button>
                  <button type="button" onClick={() => handleRejectTicket(ticket._id)} className="btn btn-danger btn-sm">
                    <X size={14} aria-hidden="true" /> Reject
                  </button>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 2: AI Support Audit Logs (AgentDecisionLog) */}
      {activeTab === 'audit' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem' }}>PII-Redacted AI Decision Audit Logs</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Immutable governance log from <code className="mono">/api/v1/ai/support/audit-logs</code> recording verified vs stripped citations, tool traces, and latency.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div className="field-group">
                <label htmlFor={auditFilterId} className="field-label">Decision</label>
                <select id={auditFilterId} className="input-field" style={{ minHeight: '36px' }} value={decisionFilter} onChange={(e) => setDecisionFilter(e.target.value)}>
                  <option value="">All Decisions</option>
                  <option value="AUTO_APPROVED">AUTO_APPROVED</option>
                  <option value="ESCALATED_TO_HUMAN">ESCALATED_TO_HUMAN</option>
                  <option value="DENIED">DENIED</option>
                  <option value="INFO_ONLY">INFO_ONLY</option>
                </select>
              </div>
              <div className="field-group">
                <label htmlFor={auditOrderIdInput} className="field-label">Order ID</label>
                <input
                  id={auditOrderIdInput}
                  type="text"
                  spellCheck={false}
                  placeholder="Filter Order ID"
                  className="input-field mono"
                  style={{ minHeight: '36px', width: '180px' }}
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value)}
                />
              </div>
              <button type="button" onClick={fetchAuditLogs} className="btn btn-primary btn-sm" disabled={auditLoading}>
                <RefreshCw size={14} aria-hidden="true" /> Query Logs
              </button>
            </div>
          </div>

          {auditLoading ? (
            <div className="surface-card" style={{ padding: '20px', color: 'var(--text-secondary)' }}>Fetching audit logs...</div>
          ) : auditError ? (
            <div className="surface-card" style={{ padding: '18px', borderLeft: '4px solid var(--danger)' }}>{auditError}</div>
          ) : auditLogs.length === 0 ? (
            <div className="surface-card" style={{ padding: '24px', color: 'var(--text-secondary)' }}>
              No AI support decision audit records match the current filter yet.
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <caption>AgentDecisionLog Governance Records ({auditLogs.length})</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Verdict</th>
                    <th scope="col">Order / Refund</th>
                    <th scope="col">Redacted Prompt</th>
                    <th scope="col">Citations &amp; Guards</th>
                    <th scope="col">Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log._id}>
                      <td className="mono" style={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                        {formatDate(log.createdAt, true)}
                      </td>
                      <td>
                        <span
                          className={`badge mono ${
                            log.refundDecision === 'AUTO_APPROVED'
                              ? 'badge-success'
                              : log.refundDecision === 'DENIED'
                                ? 'badge-danger'
                                : log.refundDecision === 'ESCALATED_TO_HUMAN'
                                  ? 'badge-warning'
                                  : 'badge-info'
                          }`}
                        >
                          {log.refundDecision}
                        </span>
                        {log.reasonCode && (
                          <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                            {log.reasonCode}
                          </div>
                        )}
                      </td>
                      <td className="mono" style={{ fontSize: '0.78rem' }}>
                        <div>{log.orderId || '—'}</div>
                        {log.computedAmount !== undefined && log.computedAmount !== null && (
                          <strong style={{ color: 'var(--accent-primary)' }}>
                            {formatCurrency(log.computedAmount, log.currency)}
                          </strong>
                        )}
                      </td>
                      <td style={{ maxWidth: '280px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {log.userMessageRedacted || '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          {(log.verifiedCitations || []).map((c, idx) => (
                            <span key={idx} className="badge badge-info mono">{c.policyId}</span>
                          ))}
                          {(log.strippedHallucinatedPolicyIds || []).map((pid, idx) => (
                            <span key={idx} className="badge badge-danger mono">Stripped {pid}</span>
                          ))}
                        </div>
                      </td>
                      <td className="mono" style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                        {log.latencyMs ? `${log.latencyMs}ms` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Live Warehouse RMA Desk */}
      {activeTab === 'rma' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem' }}>Warehouse Quality Inspection &amp; Refund Execution</h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Non-damaged returns emit <code className="mono">REFUND_PROCESSED</code> and auto-restock inventory in <code className="mono">Inventory-Service</code>; damaged items skip restocking.
              </p>
            </div>
            <button type="button" onClick={fetchRmaQueue} className="btn btn-secondary btn-sm" disabled={rmaLoading}>
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </button>
          </div>

          {rmaLoading ? (
            <div className="surface-card" style={{ padding: '20px' }}>Loading live RMA queue...</div>
          ) : rmaError ? (
            <div className="surface-card" style={{ padding: '18px', borderLeft: '4px solid var(--danger)' }}>{rmaError}</div>
          ) : rmaQueue.length === 0 ? (
            <div className="surface-card" style={{ padding: '24px', color: 'var(--text-secondary)' }}>
              No return records in Refund-Service yet.
            </div>
          ) : (
            rmaQueue.map((item) => (
              <article key={item._id} className="surface-card" style={{ padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', fontWeight: 700 }}>{item._id}</span>
                    <span className="badge badge-info">{item.status}</span>
                    {item.reasonCategory && <span className="badge badge-neutral mono">{item.reasonCategory}</span>}
                  </div>
                  <div style={{ fontWeight: 700, marginTop: '6px' }}>
                    Order {item.orderId} · {formatCurrency(item.refundAmount ?? item.originalAmount, item.currency)}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Reason: {item.reason}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {(item.status === 'RETURN_REQUESTED' || item.status === 'PICKUP_SCHEDULED') && (
                    <>
                      <button type="button" onClick={() => handleInspectReturn(item._id, true)} className="btn btn-primary btn-sm">
                        <Check size={14} aria-hidden="true" /> Pass QA (GOOD)
                      </button>
                      <button type="button" onClick={() => handleInspectReturn(item._id, false)} className="btn btn-danger btn-sm">
                        <X size={14} aria-hidden="true" /> Fail QA (DAMAGED)
                      </button>
                    </>
                  )}

                  {item.status === 'ITEM_INSPECTED' && (
                    <button
                      type="button"
                      onClick={() => handleIssueRefund(item._id, item.refundAmount ?? item.originalAmount)}
                      className="btn btn-coral btn-sm"
                    >
                      <DollarSign size={14} aria-hidden="true" /> Execute {formatCurrency(item.refundAmount ?? item.originalAmount, item.currency)} Refund
                    </button>
                  )}

                  {item.status === 'REFUND_PROCESSED' && (
                    <span className="badge badge-success">Refund Credited</span>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 4: Catalog Seeder & Coupons */}
      {activeTab === 'catalog-ops' && (
        <div className="studio-grid">
          <section className="surface-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem' }}>Publish Product to Product-Service</h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Creates real MongoDB products &amp; initializes warehouse stock automatically via RabbitMQ <code className="mono">PRODUCT_CREATED</code>.
              </p>
            </div>

            <form onSubmit={handleCreateProduct} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field-group">
                <label htmlFor={prodNameId} className="field-label">Product Name *</label>
                <input id={prodNameId} type="text" required placeholder="e.g. USB-C GaN Fast Adapter 30W" className="input-field" value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                <div className="field-group">
                  <label htmlFor={prodPriceId} className="field-label">Price (INR ₹)</label>
                  <input id={prodPriceId} type="number" min="1" required className="input-field mono" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} />
                </div>
                <div className="field-group">
                  <label htmlFor={prodStockId} className="field-label">Initial Stock</label>
                  <input id={prodStockId} type="number" min="0" required className="input-field mono" value={newProd.stock} onChange={(e) => setNewProd({ ...newProd, stock: e.target.value })} />
                </div>
                <div className="field-group">
                  <label htmlFor={prodWindowId} className="field-label">Return Window (Days)</label>
                  <input id={prodWindowId} type="number" min="0" required className="input-field mono" value={newProd.returnWindowDays} onChange={(e) => setNewProd({ ...newProd, returnWindowDays: e.target.value })} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field-group">
                  <label htmlFor={prodCatId} className="field-label">Category</label>
                  <select id={prodCatId} className="input-field" value={newProd.category} onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}>
                    <option value="Accessories">Accessories</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Footwear">Footwear</option>
                    <option value="Fashion">Fashion</option>
                    <option value="Home">Home</option>
                    <option value="fragrances">fragrances (Non-Returnable)</option>
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor={prodImageId} className="field-label">Image URL</label>
                  <input id={prodImageId} type="url" className="input-field" value={newProd.imageUrl} onChange={(e) => setNewProd({ ...newProd, imageUrl: e.target.value })} />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor={prodDescId} className="field-label">Description</label>
                <textarea id={prodDescId} rows={2} required className="input-field" value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} />
              </div>

              <label htmlFor={prodReturnableId} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', cursor: 'pointer' }}>
                <input id={prodReturnableId} type="checkbox" checked={newProd.isReturnable} onChange={(e) => setNewProd({ ...newProd, isReturnable: e.target.checked })} style={{ width: '16px', height: '16px' }} />
                <span>Returnable item (uncheck for Final Sale policy test)</span>
              </label>

              <button type="submit" disabled={creatingProduct} className="btn btn-primary">
                <PackagePlus size={16} aria-hidden="true" />
                {creatingProduct ? 'Publishing...' : 'Publish Live Product'}
              </button>
            </form>
          </section>

          <section className="surface-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h2 style={{ fontSize: '1.15rem' }}>Promotional Coupons (Admin Only)</h2>
            <form onSubmit={handleCreateCoupon} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field-group">
                <label htmlFor={couponCodeId} className="field-label">Coupon Code</label>
                <input id={couponCodeId} type="text" required placeholder="e.g. SAVE20" className="input-field mono" value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field-group">
                  <label htmlFor={couponPctId} className="field-label">Discount (%)</label>
                  <input id={couponPctId} type="number" min="1" max="100" className="input-field mono" value={discountPercent} onChange={(e) => setDiscountPercent(Number(e.target.value))} />
                </div>
                <div className="field-group">
                  <label htmlFor={couponCapId} className="field-label">Max Discount Cap (₹)</label>
                  <input id={couponCapId} type="number" min="1" className="input-field mono" value={maxDiscount} onChange={(e) => setMaxDiscount(Number(e.target.value))} />
                </div>
              </div>
              <button type="submit" className="btn btn-coral">
                <Tag size={15} aria-hidden="true" /> Create Coupon
              </button>
            </form>

            {activeCoupons.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <h3 style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>Active Coupons</h3>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {activeCoupons.map((c) => (
                    <span key={c._id || c.code} className="badge badge-success mono">
                      {c.code} · {c.discountValue}% (Cap ₹{c.maxDiscountAmount})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default DashboardPage;
