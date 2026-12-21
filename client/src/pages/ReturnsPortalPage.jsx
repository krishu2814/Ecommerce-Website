import React, { useState, useEffect, useMemo, useId } from 'react';
import {
  RotateCcw,
  Calendar,
  Printer,
  ShieldCheck,
  ShieldAlert,
  XCircle,
  CheckCircle2,
  BookOpen,
  Minus,
  Plus,
  Calculator,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDialogModal } from '../hooks/useDialogModal';
import { formatCurrency, formatDate, daysSince } from '../utils/currency';

const buildSelectedItemState = (items = []) =>
  (Array.isArray(items) ? items : []).map((item) => ({
    productId: item.productId,
    name: item.name,
    price: Number(item.price || 0),
    maxQuantity: Math.max(1, Number(item.quantity || 1)),
    selectedQuantity: Math.max(1, Number(item.quantity || 1)),
    checked: true,
  }));

const ReturnsPortalPage = ({ preSelectedOrder, onOpenSupportStudio }) => {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();

  const orderInputId = useId();
  const reasonCatId = useId();
  const reasonTextId = useId();
  const pickupAddrId = useId();
  const modeId = useId();
  const dateInputId = useId();
  const slotInputId = useId();

  const [returnsList, setReturnsList] = useState([]);
  const [myOrders, setMyOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(preSelectedOrder ? 'create' : 'list');
  const [selectedLabel, setSelectedLabel] = useState(null);
  const [schedulingReturnId, setSchedulingReturnId] = useState(null);

  const labelDialogRef = useDialogModal(Boolean(selectedLabel), () => setSelectedLabel(null));
  const pickupDialogRef = useDialogModal(Boolean(schedulingReturnId), () => setSchedulingReturnId(null));

  const [evaluationMode, setEvaluationMode] = useState('agent');
  const [orderId, setOrderId] = useState(preSelectedOrder?._id || '');
  const [selectedItemsState, setSelectedItemsState] = useState(() =>
    buildSelectedItemState(preSelectedOrder?.items)
  );
  const [reasonCategory, setReasonCategory] = useState('DAMAGED');
  const [reason, setReason] = useState('Item seal broken on delivery; requesting refund.');
  const [pickupAddress, setPickupAddress] = useState('142 Residency Road, Bengaluru, KA 560025');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastDecision, setLastDecision] = useState(null);

  const [pickupDate, setPickupDate] = useState('2026-12-26');
  const [pickupSlot, setPickupSlot] = useState('Morning (9 AM - 1 PM)');

  useEffect(() => {
    if (preSelectedOrder) {
      setOrderId(preSelectedOrder._id);
      setSelectedItemsState(buildSelectedItemState(preSelectedOrder.items));
      setActiveTab('create');
    }
  }, [preSelectedOrder]);

  useEffect(() => {
    if (!isAuthenticated) {
      setReturnsList([]);
      setMyOrders([]);
      return;
    }

    setLoading(true);
    Promise.all([
      api.get('/returns/my-returns').catch(() => ({ data: { data: [] } })),
      api.get('/orders/my-orders').catch(() => ({ data: { data: [] } })),
    ])
      .then(([retRes, ordRes]) => {
        setReturnsList(Array.isArray(retRes.data?.data) ? retRes.data.data : []);
        const orders = Array.isArray(ordRes.data?.data) ? ordRes.data.data : [];
        setMyOrders(orders);
        if (!preSelectedOrder && orders.length > 0) {
          setOrderId((prev) => prev || orders[0]._id);
          setSelectedItemsState((prev) =>
            prev.length > 0 ? prev : buildSelectedItemState(orders[0].items)
          );
        }
      })
      .finally(() => setLoading(false));
  }, [isAuthenticated, preSelectedOrder]);

  const activeOrder = useMemo(
    () => myOrders.find((o) => String(o._id) === String(orderId.trim())) || preSelectedOrder || null,
    [myOrders, orderId, preSelectedOrder]
  );

  // Sync item picker whenever user switches order from order buttons
  const selectOrder = (ord) => {
    setOrderId(ord._id);
    setSelectedItemsState(buildSelectedItemState(ord.items));
  };

  const toggleItemChecked = (productId) => {
    setSelectedItemsState((prev) =>
      prev.map((item) =>
        String(item.productId) === String(productId) ? { ...item, checked: !item.checked } : item
      )
    );
  };

  const updateItemQty = (productId, delta) => {
    setSelectedItemsState((prev) =>
      prev.map((item) => {
        if (String(item.productId) !== String(productId)) return item;
        const nextQty = Math.min(item.maxQuantity, Math.max(1, item.selectedQuantity + delta));
        return { ...item, selectedQuantity: nextQty, checked: true };
      })
    );
  };

  // Client-side educational proration preview (authoritative enforcement stays strictly in Refund-Service)
  const estimatePreview = useMemo(() => {
    const picked = selectedItemsState.filter((i) => i.checked && i.selectedQuantity > 0);
    const grossSelected = picked.reduce((s, i) => s + i.price * i.selectedQuantity, 0);
    const orderGross = activeOrder?.originalAmount ||
      (activeOrder?.items || []).reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 1), 0) ||
      grossSelected;
    const netPaid = activeOrder?.totalAmount ?? grossSelected;
    const prorationRatio = orderGross > 0 ? Math.min(1, Number(netPaid) / Number(orderGross)) : 1;
    const proratedAmount = Math.min(Number(netPaid), Math.round(grossSelected * prorationRatio * 100) / 100);

    const isCOD = String(activeOrder?.paymentMethod || '').toUpperCase() === 'COD';
    const orderStatus = String(activeOrder?.orderStatus || activeOrder?.status || '').toUpperCase();
    const deliveryAge = daysSince(activeOrder?.deliveredAt);
    const clearReason = ['DAMAGED', 'DEFECTIVE', 'WRONG_ITEM', 'MISSING_PARTS'].includes(reasonCategory);

    let routeHint = 'Evaluated on server by RefundPolicyEngine';
    let hintBadge = 'badge-info';

    if (activeOrder) {
      if (orderStatus !== 'DELIVERED') {
        routeHint = `Order is ${orderStatus || 'PENDING'} (requires DELIVERED; CONFIRMED escalates to review)`;
        hintBadge = 'badge-warning';
      } else if (deliveryAge !== null && deliveryAge > 30) {
        routeHint = `Delivered ${deliveryAge}d ago (> 30-day window -> likely DENIED, POL-RET-005)`;
        hintBadge = 'badge-danger';
      } else if (isCOD) {
        routeHint = 'COD order routes to 24h human payout verification (POL-RET-006)';
        hintBadge = 'badge-warning';
      } else if (deliveryAge !== null && deliveryAge > 7) {
        routeHint = `Delivered ${deliveryAge}d ago (8–30d window -> Human Review Queue, POL-RET-005)`;
        hintBadge = 'badge-warning';
      } else if (!clearReason) {
        routeHint = 'Reason OTHER routes to Human Review Queue (POL-RET-009)';
        hintBadge = 'badge-warning';
      } else if (proratedAmount >= 500) {
        routeHint = 'Estimated amount ≥ ₹500 routes to 24h Human Review Queue (POL-RET-002)';
        hintBadge = 'badge-warning';
      } else if (proratedAmount > 0) {
        routeHint = 'Meets < ₹500 & ≤ 7-day prepaid criteria -> Auto-Approved candidate (POL-RET-001)';
        hintBadge = 'badge-success';
      }
    }

    return {
      pickedCount: picked.length,
      grossSelected,
      prorationRatio,
      proratedAmount,
      routeHint,
      hintBadge,
    };
  }, [selectedItemsState, activeOrder, reasonCategory]);

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (!orderId.trim()) {
      addToast('Please specify or select an Order ID.', 'warning');
      return;
    }

    const pickedItems = selectedItemsState
      .filter((i) => i.checked && i.selectedQuantity > 0)
      .map((i) => ({
        productId: i.productId,
        name: i.name,
        price: i.price,
        quantity: i.selectedQuantity,
      }));

    if (selectedItemsState.length > 0 && pickedItems.length === 0) {
      addToast('Select at least one item and quantity to return.', 'warning');
      return;
    }

    setIsSubmitting(true);
    setLastDecision(null);

    try {
      if (evaluationMode === 'agent') {
        const res = await api.post('/returns/agent-evaluate', {
          orderId: orderId.trim(),
          items: pickedItems,
          reasonCategory,
          reason: reason.trim(),
          pickupAddress: pickupAddress.trim(),
        });
        const data = res.data?.data;
        setLastDecision(data);
        if (data?.returnRecord) {
          setReturnsList((prev) => [data.returnRecord, ...prev]);
        }
        addToast(`Policy Engine Verdict: ${data?.decision || 'EVALUATED'}`, 'success');
      } else {
        const res = await api.post('/returns', {
          orderId: orderId.trim(),
          items: pickedItems,
          reason: reason.trim(),
          pickupAddress: pickupAddress.trim(),
        });
        if (res.data?.data) {
          setReturnsList((prev) => [res.data.data, ...prev]);
        }
        setActiveTab('list');
        addToast('RMA return request submitted and label generated.', 'success');
      }
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to evaluate or create return.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSchedulePickup = async (e) => {
    e.preventDefault();
    if (!schedulingReturnId) return;

    try {
      await api.post(`/returns/${schedulingReturnId}/pickup`, {
        scheduledDate: pickupDate,
        pickupSlot,
        pickupAddress,
      });

      setReturnsList((prev) =>
        prev.map((r) =>
          r._id === schedulingReturnId
            ? {
                ...r,
                status: 'PICKUP_SCHEDULED',
                pickupDetails: { scheduledDate: pickupDate, pickupSlot, courierPartner: 'Express Logistics' },
              }
            : r
        )
      );
      setSchedulingReturnId(null);
      addToast('Courier pickup scheduled!', 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to schedule pickup.', 'error');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'REFUND_PROCESSED':
      case 'AUTO_APPROVED':
        return (
          <span className="badge badge-success">
            <CheckCircle2 size={12} aria-hidden="true" /> {status}
          </span>
        );
      case 'PENDING_HUMAN_REVIEW':
        return (
          <span className="badge badge-warning">
            <ShieldAlert size={12} aria-hidden="true" /> Human Review Queue (24h SLA)
          </span>
        );
      case 'REJECTED':
      case 'DENIED':
        return (
          <span className="badge badge-danger">
            <XCircle size={12} aria-hidden="true" /> {status}
          </span>
        );
      default:
        return <span className="badge badge-info">{status}</span>;
    }
  };

  const renderProgressStepper = (ret) => {
    const isHitl = ret.status === 'PENDING_HUMAN_REVIEW' || Boolean(ret.policyDecision);
    const steps = isHitl
      ? [
          { label: 'Submitted', done: true },
          { label: 'Policy Guardrails', done: true },
          {
            label: ret.status === 'PENDING_HUMAN_REVIEW' ? 'Human Review' : 'Approved / Reviewed',
            done: ret.status === 'REFUND_PROCESSED' || ret.status === 'REJECTED' || ret.status === 'PENDING_HUMAN_REVIEW',
          },
          { label: ret.status === 'REJECTED' ? 'Rejected' : 'Refund Credited', done: ret.status === 'REFUND_PROCESSED' || ret.status === 'REJECTED' },
        ]
      : [
          { label: 'Requested', done: true },
          { label: 'Pickup Scheduled', done: ret.status !== 'RETURN_REQUESTED' },
          { label: 'QA Inspected', done: ret.status === 'ITEM_INSPECTED' || ret.status === 'REFUND_PROCESSED' },
          { label: 'Refund Credited', done: ret.status === 'REFUND_PROCESSED' },
        ];

    return (
      <div
        style={{
          background: 'var(--bg-tertiary)',
          padding: '12px',
          borderRadius: 'var(--radius-md)',
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '8px',
        }}
      >
        {steps.map((st, idx) => (
          <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', textAlign: 'center' }}>
            <span
              className="mono"
              style={{
                width: '22px',
                height: '22px',
                borderRadius: 'var(--radius-full)',
                background: st.done ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                color: st.done ? 'var(--accent-primary-ink)' : 'var(--text-muted)',
                border: '1px solid var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.7rem',
                fontWeight: 700,
              }}
            >
              {st.done ? '✓' : idx + 1}
            </span>
            <span style={{ fontSize: '0.72rem', fontWeight: st.done ? 600 : 400, color: st.done ? 'var(--text-primary)' : 'var(--text-muted)' }}>
              {st.label}
            </span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem' }}>Returns &amp; Deterministic Refund RMA</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '4px' }}>
            Select specific items for partial prorated returns, preview policy routing (&lt; ₹500 within 7d), or schedule courier pickups.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {onOpenSupportStudio && (
            <button type="button" onClick={onOpenSupportStudio} className="btn btn-secondary btn-sm">
              <BookOpen size={14} aria-hidden="true" /> View Policy Rules
            </button>
          )}
          <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-secondary)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`btn btn-sm ${activeTab === 'list' ? 'btn-primary' : 'btn-ghost'}`}
            >
              My Returns ({returnsList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`btn btn-sm ${activeTab === 'create' ? 'btn-primary' : 'btn-ghost'}`}
            >
              + New Return / Refund
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'list' ? (
        loading ? (
          <div className="surface-card" style={{ padding: '24px', color: 'var(--text-secondary)' }}>
            Loading returns from Refund-Service...
          </div>
        ) : returnsList.length === 0 ? (
          <div className="surface-card" style={{ padding: '54px 20px', textAlign: 'center' }}>
            <RotateCcw size={44} color="var(--text-muted)" style={{ margin: '0 auto 14px' }} aria-hidden="true" />
            <h2 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>No Return Tickets</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '18px' }}>
              You haven’t initiated any return or policy-checked refund requests yet.
            </p>
            <button type="button" onClick={() => setActiveTab('create')} className="btn btn-primary">
              Request Return or Refund
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {returnsList.map((ret) => (
              <article key={ret._id} className="surface-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
                  <div>
                    <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                      {ret._id}
                    </span>
                    <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginLeft: '10px' }}>
                      Order {ret.orderId} · {formatDate(ret.createdAt)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {ret.policyDecision?.decision && (
                      <span className="badge badge-neutral mono">{ret.policyDecision.decision}</span>
                    )}
                    {getStatusBadge(ret.status)}
                  </div>
                </div>

                {renderProgressStepper(ret)}

                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                      Reason: <strong style={{ color: 'var(--text-primary)' }}>{ret.reason}</strong>
                    </div>
                    {ret.policyDecision?.reasonCode && (
                      <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        Policy Code: {ret.policyDecision.reasonCode}
                      </div>
                    )}
                  </div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: '1.02rem' }}>
                    {formatCurrency(ret.refundAmount ?? ret.originalAmount, ret.currency)}
                  </div>
                </div>

                {Array.isArray(ret.policyDecision?.citations) && ret.policyDecision.citations.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {ret.policyDecision.citations.map((c, idx) => (
                      <span key={idx} className="badge badge-info mono">
                        {c.policyId || c}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                  {ret.shippingLabel && (
                    <button type="button" onClick={() => setSelectedLabel(ret.shippingLabel)} className="btn btn-secondary btn-sm">
                      <Printer size={14} aria-hidden="true" /> Shipping Label
                    </button>
                  )}
                  {ret.status === 'RETURN_REQUESTED' && (
                    <button type="button" onClick={() => setSchedulingReturnId(ret._id)} className="btn btn-primary btn-sm">
                      <Calendar size={14} aria-hidden="true" /> Schedule Pickup
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <section className="surface-card" style={{ maxWidth: '720px', margin: '0 auto', width: '100%', padding: '28px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <h2 style={{ fontSize: '1.25rem' }}>Submit Partial or Full Return</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Pick individual items &amp; quantities to preview coupon-adjusted proration (<code className="mono">POL-RET-007</code>) before submitting.
            </p>
          </div>

          <form onSubmit={handleSubmitReturn} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="field-group">
              <label htmlFor={modeId} className="field-label">Submission Workflow</label>
              <select id={modeId} className="input-field" value={evaluationMode} onChange={(e) => setEvaluationMode(e.target.value)}>
                <option value="agent">Policy Guardrail Evaluation (POST /returns/agent-evaluate)</option>
                <option value="standard">Standard Courier RMA Request (POST /returns)</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor={orderInputId} className="field-label">Order ID</label>
              <input
                id={orderInputId}
                type="text"
                required
                spellCheck={false}
                placeholder="Paste Order ID or pick an order below"
                className="input-field mono"
                value={orderId}
                onChange={(e) => {
                  const val = e.target.value;
                  setOrderId(val);
                  const found = myOrders.find((o) => String(o._id) === String(val.trim()));
                  if (found) setSelectedItemsState(buildSelectedItemState(found.items));
                }}
              />
              {myOrders.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {myOrders.slice(0, 5).map((o) => (
                    <button
                      key={o._id}
                      type="button"
                      onClick={() => selectOrder(o)}
                      className={`btn btn-sm mono ${String(orderId) === String(o._id) ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: '0.72rem' }}
                    >
                      {String(o._id).slice(-8)} · {formatCurrency(o.totalAmount, o.currency)} ({o.orderStatus || o.status})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Item & Quantity Partial Return Selector */}
            {selectedItemsState.length > 0 && (
              <fieldset style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <legend className="field-label" style={{ padding: '0 6px' }}>
                  Select Items &amp; Quantities to Return
                </legend>
                {selectedItemsState.map((item) => (
                  <div
                    key={item.productId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap',
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      background: item.checked ? 'var(--bg-tertiary)' : 'transparent',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', flex: 1, minWidth: '180px' }}>
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={() => toggleItemChecked(item.productId)}
                        style={{ width: '16px', height: '16px' }}
                      />
                      <div>
                        <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>{item.name}</div>
                        <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {formatCurrency(item.price, activeOrder?.currency)} each · Ordered {item.maxQuantity}
                        </div>
                      </div>
                    </label>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        aria-label={`Decrease return quantity for ${item.name}`}
                        disabled={!item.checked || item.selectedQuantity <= 1}
                        onClick={() => updateItemQty(item.productId, -1)}
                        className="btn btn-secondary btn-sm"
                        style={{ width: '28px', minHeight: '28px', padding: 0 }}
                      >
                        <Minus size={12} aria-hidden="true" />
                      </button>
                      <span className="mono" style={{ minWidth: '22px', textAlign: 'center', fontWeight: 700, fontSize: '0.84rem' }}>
                        {item.selectedQuantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase return quantity for ${item.name}`}
                        disabled={!item.checked || item.selectedQuantity >= item.maxQuantity}
                        onClick={() => updateItemQty(item.productId, 1)}
                        className="btn btn-secondary btn-sm"
                        style={{ width: '28px', minHeight: '28px', padding: 0 }}
                      >
                        <Plus size={12} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}

                {/* Live Proration & Routing Estimator */}
                <div className="surface-elevated" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
                      <Calculator size={14} color="var(--accent-primary)" aria-hidden="true" />
                      Estimated Refund (Prorated):
                    </span>
                    <strong className="mono" style={{ fontSize: '1rem', color: 'var(--accent-primary)' }}>
                      {formatCurrency(estimatePreview.proratedAmount, activeOrder?.currency)}
                    </strong>
                  </div>
                  {estimatePreview.prorationRatio < 1 && (
                    <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      Coupon adjustment factor: {(estimatePreview.prorationRatio * 100).toFixed(0)}% of {formatCurrency(estimatePreview.grossSelected, activeOrder?.currency)} sticker value
                    </div>
                  )}
                  <div>
                    <span className={`badge ${estimatePreview.hintBadge}`} style={{ textTransform: 'none', fontSize: '0.72rem' }}>
                      {estimatePreview.routeHint}
                    </span>
                  </div>
                </div>
              </fieldset>
            )}

            {evaluationMode === 'agent' && (
              <div className="field-group">
                <label htmlFor={reasonCatId} className="field-label">Reason Category</label>
                <select id={reasonCatId} className="input-field" value={reasonCategory} onChange={(e) => setReasonCategory(e.target.value)}>
                  <option value="DAMAGED">DAMAGED (No restock)</option>
                  <option value="DEFECTIVE">DEFECTIVE (No restock)</option>
                  <option value="WRONG_ITEM">WRONG_ITEM (Restocked)</option>
                  <option value="MISSING_PARTS">MISSING_PARTS</option>
                  <option value="OTHER">OTHER (Escalates to HITL)</option>
                </select>
              </div>
            )}

            <div className="field-group">
              <label htmlFor={reasonTextId} className="field-label">Return / Issue Details</label>
              <textarea id={reasonTextId} rows={2} required className="input-field" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>

            <div className="field-group">
              <label htmlFor={pickupAddrId} className="field-label">Pickup Address</label>
              <textarea id={pickupAddrId} rows={2} required className="input-field" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
            </div>

            <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-lg">
              <ShieldCheck size={17} aria-hidden="true" />
              {isSubmitting ? 'Processing Request...' : evaluationMode === 'agent' ? 'Evaluate Policy & Submit' : 'Submit RMA & Generate Label'}
            </button>
          </form>

          {lastDecision && (
            <div className="surface-elevated animate-enter" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                {getStatusBadge(lastDecision.decision)}
                <span className="mono" style={{ fontWeight: 700 }}>
                  {formatCurrency(lastDecision.refundAmount ?? lastDecision.computedAmount, lastDecision.currency)}
                </span>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{lastDecision.summary}</p>
            </div>
          )}
        </section>
      )}

      {/* Pickup Schedule Dialog */}
      <dialog ref={pickupDialogRef} closedby="any" className="native-modal" aria-labelledby="pickup-dialog-title">
        <h1 id="pickup-dialog-title" style={{ fontSize: '1.25rem', marginBottom: '14px' }}>Schedule Courier Pickup</h1>
        <form onSubmit={handleSchedulePickup} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="field-group">
            <label htmlFor={dateInputId} className="field-label">Pickup Date</label>
            <input id={dateInputId} type="date" required className="input-field" value={pickupDate} onChange={(e) => setPickupDate(e.target.value)} />
          </div>
          <div className="field-group">
            <label htmlFor={slotInputId} className="field-label">Preferred Time Slot</label>
            <select id={slotInputId} className="input-field" value={pickupSlot} onChange={(e) => setPickupSlot(e.target.value)}>
              <option>Morning (9 AM - 1 PM)</option>
              <option>Afternoon (2 PM - 6 PM)</option>
              <option>Evening (6 PM - 9 PM)</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Confirm Pickup</button>
            <button type="button" onClick={() => setSchedulingReturnId(null)} className="btn btn-secondary">Cancel</button>
          </div>
        </form>
      </dialog>

      {/* Printable Label Dialog */}
      <dialog ref={labelDialogRef} closedby="any" className="native-modal" aria-labelledby="label-dialog-title">
        {selectedLabel && (
          <>
            <h1 id="label-dialog-title" style={{ fontSize: '1.15rem', marginBottom: '12px' }}>Prepaid Commercial Return Label</h1>
            <div style={{ background: '#ffffff', color: '#101218', border: '2px dashed #374151', padding: '20px', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontWeight: 800, textTransform: 'uppercase' }}>
                {selectedLabel.carrier || 'EXPRESS LOGISTICS RETURNS'}
              </div>
              <div
                style={{
                  height: '44px',
                  background: 'repeating-linear-gradient(90deg, #111827 0, #111827 3px, transparent 3px, transparent 6px, #111827 6px, #111827 10px, transparent 10px, transparent 12px)',
                  margin: '14px auto',
                  width: '80%',
                }}
              />
              <div className="mono" style={{ fontWeight: 700, fontSize: '0.95rem' }}>{selectedLabel.trackingNumber}</div>
              <div style={{ borderTop: '1px solid #e5e7eb', marginTop: '14px', paddingTop: '10px', textAlign: 'left', fontSize: '0.8rem' }}>
                <div><strong>TO:</strong> NexStore Returns Hub, Bengaluru</div>
                <div><strong>FROM:</strong> {selectedLabel.pickupAddress}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
              <button type="button" onClick={() => window.print()} className="btn btn-primary" style={{ flex: 1 }}>
                <Printer size={15} aria-hidden="true" /> Print Label
              </button>
              <button type="button" onClick={() => setSelectedLabel(null)} className="btn btn-secondary">Close</button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
};

export default ReturnsPortalPage;
