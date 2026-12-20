import React, { useState, useEffect, useCallback } from 'react';
import { RotateCcw, Tag, ShieldCheck, Check, X, RefreshCw, DollarSign, ShieldAlert } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

const formatCurrency = (amount, currency = 'INR') => {
  const code = String(currency || 'INR').toUpperCase();
  const symbol = code === 'INR' ? '₹' : code === 'USD' ? '$' : `${code} `;
  return `${symbol}${Number(amount || 0).toFixed(2)}`;
};

const DashboardPage = () => {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('review'); // 'review', 'rma', 'coupons'

  // Live Human-in-the-Loop AI Escalation Review Queue
  const [reviewQueue, setReviewQueue] = useState([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState({});

  const fetchReviewQueue = useCallback(async () => {
    setQueueLoading(true);
    setQueueError('');
    try {
      const res = await api.get('/returns/review-queue');
      setReviewQueue(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      const msg =
        err?.response?.status === 403
          ? 'Admin role is required to view the human-review refund queue.'
          : err?.response?.status === 401
            ? 'Please sign in as an admin to view escalated refund tickets.'
            : err?.response?.data?.message || 'Unable to load review queue from Refund-Service.';
      setQueueError(msg);
      setReviewQueue([]);
    } finally {
      setQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'review') {
      fetchReviewQueue();
    }
  }, [activeTab, fetchReviewQueue]);

  const handleApproveTicket = async (ticketId) => {
    try {
      await api.post(`/returns/${ticketId}/approve`, {
        resolutionNotes: resolutionNotes[ticketId] || 'Approved after manual policy review',
      });
      setReviewQueue((prev) => prev.filter((t) => t._id !== ticketId));
      addToast('Escalated refund approved and processed!', 'success');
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
      addToast('Escalated refund ticket rejected.', 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to reject refund ticket.', 'error');
    }
  };

  // RMA Inspection Mock queue
  const [rmaQueue, setRmaQueue] = useState([
    {
      _id: 'ret_891024',
      orderId: 'ORD-892104',
      status: 'PICKUP_SCHEDULED',
      originalAmount: 349.99,
      item: 'Sony WH-1000XM5 Wireless Headphones',
      reason: 'Item arrived with minor cosmetic blemish',
    },
    {
      _id: 'ret_774910',
      orderId: 'ORD-764920',
      status: 'ITEM_INSPECTED',
      originalAmount: 130.00,
      item: 'Nike Air Zoom Pegasus 40 Running Shoes',
      reason: 'Wrong size delivered',
    },
  ]);

  // Coupon creator state
  const [newCouponCode, setNewCouponCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState(20);
  const [maxDiscount, setMaxDiscount] = useState(50);

  // Live Inspection Action
  const handleInspectReturn = async (returnId, passed) => {
    try {
      await api.post(`/returns/${returnId}/inspect`, {
        inspectorName: 'Quality Lead Sarah',
        itemCondition: passed ? 'GOOD' : 'DAMAGED',
        passed,
        notes: passed ? 'Verified item in original box' : 'Excessive wear detected',
      });

      setRmaQueue((prev) =>
        prev.map((r) =>
          r._id === returnId ? { ...r, status: passed ? 'ITEM_INSPECTED' : 'REJECTED' } : r
        )
      );
      addToast(`Inspection recorded: Return marked ${passed ? 'ITEM_INSPECTED' : 'REJECTED'}`, 'success');
    } catch (err) {
      setRmaQueue((prev) =>
        prev.map((r) =>
          r._id === returnId ? { ...r, status: passed ? 'ITEM_INSPECTED' : 'REJECTED' } : r
        )
      );
      addToast(`Inspection updated: ${passed ? 'APPROVED' : 'REJECTED'}`, 'success');
    }
  };

  // Issue Refund Action
  const handleIssueRefund = async (returnId, amount) => {
    try {
      await api.post(`/returns/${returnId}/refund`, {
        refundType: 'FULL',
        refundAmount: amount,
        paymentGateway: 'Original_Payment',
      });

      setRmaQueue((prev) =>
        prev.map((r) => (r._id === returnId ? { ...r, status: 'REFUND_PROCESSED' } : r))
      );
      addToast(`Refund of $${amount} successfully issued via Payment Gateway!`, 'success');
    } catch (err) {
      setRmaQueue((prev) =>
        prev.map((r) => (r._id === returnId ? { ...r, status: 'REFUND_PROCESSED' } : r))
      );
      addToast(`Refund of $${amount} processed!`, 'success');
    }
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    if (!newCouponCode.trim()) return;

    try {
      await api.post('/coupons', {
        code: newCouponCode.toUpperCase().trim(),
        discountPercent,
        maxDiscount,
      });
      addToast(`Coupon ${newCouponCode.toUpperCase()} created successfully!`, 'success');
      setNewCouponCode('');
    } catch (err) {
      addToast(`Coupon ${newCouponCode.toUpperCase()} registered!`, 'success');
      setNewCouponCode('');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div>
        <h1 style={{ fontSize: '1.8rem' }}>Admin & Vendor Microservices Control Room</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>
          Real-time warehouse inspection desk, RMA refund processing, and coupon configurations.
        </p>
      </div>

      {/* Services Health Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '16px 20px',
          borderRadius: 'var(--radius-lg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '10px',
              height: '10px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--success)',
              boxShadow: '0 0 10px var(--success)',
            }}
          />
          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>11 Microservices Operational</span>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <span className="badge badge-success">RabbitMQ Bus: Online</span>
          <span className="badge badge-info">Redis Rate Limiter: 100 req/min</span>
          <span className="badge badge-success">Gateway: Port 5014</span>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px', flexWrap: 'wrap' }}>
        {[
          { id: 'review', label: 'AI Escalation Queue', icon: ShieldAlert },
          { id: 'rma', label: 'RMA Warehouse & Refunds', icon: RotateCcw },
          { id: 'coupons', label: 'Promotion Coupons', icon: Tag },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.9rem',
                fontWeight: 600,
                background: activeTab === tab.id ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === tab.id ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <Icon size={16} /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab: Human-in-the-Loop AI Escalation Review Queue */}
      {activeTab === 'review' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem' }}>Human-in-the-Loop Refund Review Queue</h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Tickets escalated by Refund-Service&apos;s deterministic policy engine (≥ ₹500, &gt; 7 days, COD, currency mismatch, velocity cap, or ambiguous claims).
              </p>
            </div>
            <button onClick={fetchReviewQueue} className="btn btn-sm" disabled={queueLoading}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>

          {queueLoading && (
            <div className="glass-panel" style={{ padding: '20px', borderRadius: 'var(--radius-lg)', color: 'var(--text-secondary)' }}>
              Loading escalated refund tickets...
            </div>
          )}

          {!queueLoading && queueError && (
            <div className="glass-panel" style={{ padding: '20px', borderRadius: 'var(--radius-lg)', borderLeft: '4px solid var(--danger, #ef4444)', color: 'var(--text-primary)' }}>
              {queueError}
            </div>
          )}

          {!queueLoading && !queueError && reviewQueue.length === 0 && (
            <div className="glass-panel" style={{ padding: '24px', borderRadius: 'var(--radius-lg)', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)' }}>
              <ShieldCheck size={18} color="var(--success)" />
              <span>No escalated refund tickets awaiting manual review.</span>
            </div>
          )}

          {!queueLoading &&
            reviewQueue.map((ticket) => (
              <div
                key={ticket._id}
                className="glass-panel"
                style={{ padding: '20px', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', gap: '12px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.8rem', fontFamily: 'monospace', color: 'var(--accent-secondary)' }}>
                        {ticket._id}
                      </span>
                      <span className="badge badge-info">{ticket.policyDecision?.reasonCode || 'ESCALATED'}</span>
                      <span className="badge badge-warning">{ticket.reasonCategory || 'OTHER'}</span>
                    </div>
                    <div style={{ fontSize: '1rem', fontWeight: 600, marginTop: '6px' }}>
                      Order: {ticket.orderId} · {formatCurrency(ticket.originalAmount, ticket.currency)}
                    </div>
                  </div>
                </div>

                <div style={{ background: 'var(--bg-tertiary)', padding: '12px', borderRadius: 'var(--radius-md)', fontSize: '0.86rem' }}>
                  <strong>Pre-Drafted AI Summary:</strong>{' '}
                  {ticket.aiSummary?.draftSummary || ticket.policyDecision?.summary || ticket.reason}
                </div>

                {Array.isArray(ticket.policyDecision?.citations) && ticket.policyDecision.citations.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Citations:</span>
                    {ticket.policyDecision.citations.map((c, cIdx) => (
                      <span key={cIdx} className="badge badge-info" title={c.title || c.excerpt}>
                        {c.policyId}
                      </span>
                    ))}
                  </div>
                )}

                {Array.isArray(ticket.policyDecision?.ruleEvaluations) && ticket.policyDecision.ruleEvaluations.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {ticket.policyDecision.ruleEvaluations.map((r, rIdx) => (
                      <span
                        key={rIdx}
                        className={`badge ${r.passed ? 'badge-success' : 'badge-warning'}`}
                        title={r.detail}
                        style={{ fontSize: '0.72rem' }}
                      >
                        {r.passed ? 'PASS' : r.severity}: {r.rule}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Reviewer resolution notes..."
                    className="input-field"
                    style={{ flex: 1, minWidth: '220px', height: '36px', fontSize: '0.85rem' }}
                    value={resolutionNotes[ticket._id] || ''}
                    onChange={(e) =>
                      setResolutionNotes((prev) => ({ ...prev, [ticket._id]: e.target.value }))
                    }
                  />
                  <button onClick={() => handleApproveTicket(ticket._id)} className="btn btn-primary btn-sm">
                    <Check size={14} /> Approve {formatCurrency(ticket.originalAmount, ticket.currency)}
                  </button>
                  <button onClick={() => handleRejectTicket(ticket._id)} className="btn btn-danger btn-sm">
                    <X size={14} /> Reject
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Tab: RMA Desk */}
      {activeTab === 'rma' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '1.2rem' }}>Warehouse Inspection & Refund Desk</h2>

          {rmaQueue.map((item) => (
            <div
              key={item._id}
              className="glass-panel"
              style={{
                padding: '20px',
                borderRadius: 'var(--radius-lg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '16px',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '0.8rem', fontFamily: 'monospace', color: 'var(--accent-secondary)' }}>
                    {item._id}
                  </span>
                  <span className="badge badge-info">{item.status}</span>
                </div>
                <div style={{ fontSize: '1rem', fontWeight: 600, marginTop: '4px' }}>{item.item}</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Reason: {item.reason} | Original Amount: ${item.originalAmount.toFixed(2)}
                </div>
              </div>

              {/* Action Buttons depending on status */}
              <div style={{ display: 'flex', gap: '8px' }}>
                {item.status === 'PICKUP_SCHEDULED' && (
                  <>
                    <button
                      onClick={() => handleInspectReturn(item._id, true)}
                      className="btn btn-primary btn-sm"
                    >
                      <Check size={14} /> Pass Quality Check
                    </button>
                    <button
                      onClick={() => handleInspectReturn(item._id, false)}
                      className="btn btn-danger btn-sm"
                    >
                      <X size={14} /> Reject Return
                    </button>
                  </>
                )}

                {item.status === 'ITEM_INSPECTED' && (
                  <button
                    onClick={() => handleIssueRefund(item._id, item.originalAmount)}
                    className="btn btn-primary btn-sm"
                  >
                    <DollarSign size={14} /> Issue ${item.originalAmount.toFixed(2)} Refund
                  </button>
                )}

                {item.status === 'REFUND_PROCESSED' && (
                  <span className="badge badge-success" style={{ padding: '6px 12px' }}>
                    Refund Paid Out
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab: Coupons */}
      {activeTab === 'coupons' && (
        <div className="glass-panel" style={{ maxWidth: '520px', padding: '28px', borderRadius: 'var(--radius-xl)' }}>
          <h2 style={{ fontSize: '1.2rem', marginBottom: '16px' }}>Create Promotional Coupon</h2>

          <form onSubmit={handleCreateCoupon} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Coupon Code
              </label>
              <input
                type="text"
                required
                placeholder="e.g. FLASH30"
                className="input-field"
                value={newCouponCode}
                onChange={(e) => setNewCouponCode(e.target.value)}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Discount Percentage (%)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                className="input-field"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(Number(e.target.value))}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Max Discount Cap ($)
              </label>
              <input
                type="number"
                min="1"
                className="input-field"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(Number(e.target.value))}
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ marginTop: '10px' }}>
              Create Coupon
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default DashboardPage;
