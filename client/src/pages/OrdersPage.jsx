import React, { useState, useEffect, useMemo, useId } from 'react';
import {
  Package,
  RotateCcw,
  ShieldCheck,
  Clock,
  Database,
  Search,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDialogModal } from '../hooks/useDialogModal';
import { formatCurrency, formatDate, daysSince } from '../utils/currency';

const DEFAULT_DEMO_ORDERS = [
  {
    _id: 'ORD-DEMO-449',
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    deliveredAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    orderStatus: 'DELIVERED',
    paymentMethod: 'CARD',
    currency: 'INR',
    originalAmount: 449,
    discountAmount: 0,
    totalAmount: 449,
    items: [
      {
        productId: 'prod_fast_1',
        name: 'Anodized Aluminum MagSafe Desk Dock',
        price: 449,
        quantity: 1,
        image: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?auto=format&fit=crop&w=200&q=80',
      },
    ],
  },
  {
    _id: 'ORD-DEMO-892',
    createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
    orderStatus: 'CONFIRMED',
    paymentMethod: 'UPI',
    currency: 'INR',
    originalAmount: 8995,
    discountAmount: 500,
    couponCode: 'SAVE500',
    totalAmount: 8495,
    items: [
      {
        productId: 'prod_3',
        name: 'Nike Air Zoom Pegasus 40 Road Runners',
        price: 8995,
        quantity: 1,
        image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=200&q=80',
      },
    ],
  },
];

const OrdersPage = ({ onNavigateToReturns, onAskSupportForOrder, onContinueShopping }) => {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const orderSearchId = useId();

  const [orders, setOrders] = useState([]);
  const [source, setSource] = useState('demo');
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [orderQuery, setOrderQuery] = useState('');
  const [invoiceOrder, setInvoiceOrder] = useState(null);

  const invoiceDialogRef = useDialogModal(Boolean(invoiceOrder), () => setInvoiceOrder(null), { lightDismiss: true });

  useEffect(() => {
    const fetchOrders = async () => {
      if (!isAuthenticated) {
        setOrders(DEFAULT_DEMO_ORDERS);
        setSource('demo');
        return;
      }

      try {
        setLoading(true);
        const res = await api.get('/orders/my-orders');
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setOrders(list);
        setSource('live');
      } catch {
        setOrders(DEFAULT_DEMO_ORDERS);
        setSource('demo');
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [isAuthenticated]);

  const handleCancelOrder = async (orderId) => {
    try {
      await api.patch(`/orders/${orderId}/cancel`);
      setOrders((prev) =>
        prev.map((o) =>
          o._id === orderId ? { ...o, status: 'CANCELLED', orderStatus: 'CANCELLED' } : o
        )
      );
      addToast(`Order ${orderId} cancelled. Inventory release & refund triggered.`, 'info');
    } catch (err) {
      addToast(err?.response?.data?.message || `Failed to cancel order ${orderId}.`, 'error');
    }
  };

  const summary = useMemo(() => {
    let returnWindowOpen = 0;
    let totalSaved = 0;
    for (const o of orders) {
      const st = o.orderStatus || o.status;
      const d = daysSince(o.deliveredAt);
      if (st === 'DELIVERED' && (d === null || d <= 7)) returnWindowOpen += 1;
      totalSaved += Number(o.discountAmount || 0);
    }
    return { returnWindowOpen, totalSaved };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const st = String(order.orderStatus || order.status || 'PENDING').toUpperCase();
      const ageDays = daysSince(order.deliveredAt);

      if (statusFilter === 'ACTIVE' && !['PENDING', 'READY_FOR_PAYMENT', 'CONFIRMED', 'SHIPPED'].includes(st)) {
        return false;
      }
      if (statusFilter === 'DELIVERED' && st !== 'DELIVERED') {
        return false;
      }
      if (statusFilter === 'FAST_WINDOW' && (st !== 'DELIVERED' || (ageDays !== null && ageDays > 7))) {
        return false;
      }
      if (statusFilter === 'CANCELLED' && st !== 'CANCELLED') {
        return false;
      }

      if (q) {
        const matchId = String(order._id || '').toLowerCase().includes(q) ||
          String(order.orderNumber || '').toLowerCase().includes(q);
        const matchMethod = String(order.paymentMethod || '').toLowerCase().includes(q);
        const matchItem = (order.items || []).some((i) => String(i.name || '').toLowerCase().includes(q));
        if (!matchId && !matchMethod && !matchItem) return false;
      }

      return true;
    });
  }, [orders, statusFilter, orderQuery]);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'DELIVERED':
        return <span className="badge badge-success">Delivered</span>;
      case 'CONFIRMED':
        return <span className="badge badge-info">Confirmed</span>;
      case 'SHIPPED':
        return <span className="badge badge-warning">Shipped</span>;
      case 'CANCELLED':
        return <span className="badge badge-danger">Cancelled</span>;
      default:
        return <span className="badge badge-warning">{status}</span>;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '1.75rem' }}>Orders &amp; Saga Lifecycle</h1>
            <span className="badge badge-neutral mono">
              <Database size={12} aria-hidden="true" /> {source === 'live' ? 'Live Order-Service' : 'Preview Sample'}
            </span>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '4px' }}>
            Filter by delivery window, inspect printable invoices, or launch a policy check directly on any order.
          </p>
        </div>

        <button type="button" onClick={onContinueShopping} className="btn btn-secondary btn-sm">
          Continue Shopping
        </button>
      </div>

      {/* Customer Metrics & Filter Toolbar */}
      {orders.length > 0 && (
        <div className="surface-card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: `All (${orders.length})` },
                { id: 'ACTIVE', label: 'In Progress' },
                { id: 'DELIVERED', label: 'Delivered' },
                { id: 'FAST_WINDOW', label: `7d Return Window (${summary.returnWindowOpen})` },
                { id: 'CANCELLED', label: 'Cancelled' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`btn btn-sm ${statusFilter === tab.id ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ borderRadius: 'var(--radius-full)' }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {summary.totalSaved > 0 && (
              <span className="badge badge-success mono">
                Coupon Savings: {formatCurrency(summary.totalSaved)}
              </span>
            )}
          </div>

          <search>
            <div style={{ position: 'relative', maxWidth: '420px' }}>
              <label htmlFor={orderSearchId} className="visually-hidden">
                Filter orders by ID, product name, or payment method
              </label>
              <Search size={15} aria-hidden="true" style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-muted)' }} />
              <input
                id={orderSearchId}
                type="search"
                spellCheck={false}
                placeholder="Search by Order ID, item name, or payment method..."
                className="input-field"
                style={{ paddingLeft: '36px', minHeight: '38px', fontSize: '0.85rem' }}
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
              />
            </div>
          </search>
        </div>
      )}

      {loading ? (
        <div className="surface-card" style={{ padding: '24px', color: 'var(--text-secondary)' }}>
          Loading orders from Order-Service...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="surface-card" style={{ padding: '54px 20px', textAlign: 'center' }}>
          <Package size={44} color="var(--text-muted)" style={{ margin: '0 auto 14px' }} aria-hidden="true" />
          <h2 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>
            {orders.length === 0 ? 'No orders placed yet' : 'No orders match your filter'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '18px' }}>
            {orders.length === 0
              ? 'Explore the catalog and complete checkout to track live microservice Saga events here.'
              : 'Clear your status filter or search query to inspect all orders.'}
          </p>
          {orders.length === 0 ? (
            <button type="button" onClick={onContinueShopping} className="btn btn-primary">
              Start Shopping
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setOrderQuery('');
              }}
              className="btn btn-secondary btn-sm"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {filteredOrders.map((order) => {
            const currentStatus = order.orderStatus || order.status || 'PENDING';
            const isDelivered = currentStatus === 'DELIVERED';
            const isCancelled = currentStatus === 'CANCELLED';
            const ageDays = daysSince(order.deliveredAt);
            const fastTrackCandidate =
              isDelivered &&
              ageDays !== null &&
              ageDays <= 7 &&
              Number(order.totalAmount) < 500 &&
              String(order.paymentMethod || '').toUpperCase() !== 'COD';

            return (
              <article
                key={order._id}
                className="surface-card"
                style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '14px' }}>
                  <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Placed</div>
                      <div className="mono" style={{ fontSize: '0.86rem', fontWeight: 600 }}>{formatDate(order.createdAt)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Net Paid</div>
                      <div className="mono" style={{ fontSize: '0.94rem', fontWeight: 700 }}>
                        {formatCurrency(order.totalAmount, order.currency)}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Method</div>
                      <div className="mono" style={{ fontSize: '0.84rem' }}>{order.paymentMethod || 'ONLINE'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Order ID</div>
                      <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--accent-primary)' }}>{order._id}</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {fastTrackCandidate && (
                      <span className="badge badge-success">
                        <Clock size={11} aria-hidden="true" /> Fast-Track Refund Eligible
                      </span>
                    )}
                    {order.couponCode && (
                      <span className="badge badge-info mono">Promo: {order.couponCode}</span>
                    )}
                    {getStatusBadge(currentStatus)}
                  </div>
                </div>

                {!isCancelled && (
                  <div
                    style={{
                      background: 'var(--bg-tertiary)',
                      padding: '14px',
                      borderRadius: 'var(--radius-md)',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: '8px',
                    }}
                  >
                    {[
                      { step: 1, label: 'Placed', done: true },
                      { step: 2, label: 'Confirmed', done: currentStatus !== 'PENDING' },
                      { step: 3, label: 'Shipped', done: currentStatus === 'SHIPPED' || isDelivered },
                      { step: 4, label: 'Delivered', done: isDelivered },
                    ].map((st) => (
                      <div key={st.step} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', textAlign: 'center' }}>
                        <span
                          className="mono"
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: 'var(--radius-full)',
                            background: st.done ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                            color: st.done ? 'var(--accent-primary-ink)' : 'var(--text-muted)',
                            border: '1px solid var(--border-subtle)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                          }}
                        >
                          {st.done ? '✓' : st.step}
                        </span>
                        <span style={{ fontSize: '0.74rem', fontWeight: st.done ? 600 : 400, color: st.done ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                          {st.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {(order.items || []).map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <img
                        src={item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200'}
                        alt={item.name}
                        style={{ width: '46px', height: '46px', objectFit: 'cover', borderRadius: 'var(--radius-sm)' }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{item.name}</div>
                        <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          Qty {item.quantity} × {formatCurrency(item.price, order.currency)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setInvoiceOrder(order)}
                    className="btn btn-secondary btn-sm"
                  >
                    <FileText size={14} aria-hidden="true" /> Tax Invoice
                  </button>

                  {source === 'live' && !isCancelled && !isDelivered && (
                    <button type="button" onClick={() => handleCancelOrder(order._id)} className="btn btn-danger btn-sm">
                      Cancel Order
                    </button>
                  )}

                  {onAskSupportForOrder && (
                    <button
                      type="button"
                      onClick={() => onAskSupportForOrder(order._id)}
                      className="btn btn-secondary btn-sm"
                    >
                      <ShieldCheck size={14} aria-hidden="true" /> Check Support &amp; Refund Policy
                    </button>
                  )}

                  {isDelivered && (
                    <button
                      type="button"
                      onClick={() => onNavigateToReturns(order)}
                      className="btn btn-primary btn-sm"
                    >
                      <RotateCcw size={14} aria-hidden="true" /> Request Refund / RMA
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Printable Tax Invoice Dialog */}
      <dialog ref={invoiceDialogRef} closedby="any" className="native-modal native-modal-wide" aria-labelledby="invoice-dialog-title">
        {invoiceOrder && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <span className="badge badge-neutral mono" style={{ marginBottom: '6px' }}>TAX INVOICE / RECEIPT</span>
                <h1 id="invoice-dialog-title" style={{ fontSize: '1.25rem' }}>
                  Order {invoiceOrder.orderNumber || invoiceOrder._id}
                </h1>
              </div>
              <button type="button" onClick={() => setInvoiceOrder(null)} className="btn btn-ghost btn-sm" aria-label="Close invoice dialog">
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="surface-card" style={{ padding: '16px', marginBottom: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', fontSize: '0.82rem' }}>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Order Date</div>
                <strong className="mono">{formatDate(invoiceOrder.createdAt, true)}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Delivered At</div>
                <strong className="mono">{formatDate(invoiceOrder.deliveredAt)}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Payment Method</div>
                <strong className="mono">{invoiceOrder.paymentMethod || 'ONLINE'}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)' }}>Transaction ID</div>
                <strong className="mono">{invoiceOrder.transactionId || 'N/A'}</strong>
              </div>
            </div>

            <div className="table-scroll" style={{ marginBottom: '16px' }}>
              <table className="data-table">
                <caption className="visually-hidden">Invoice Line Items</caption>
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col">Qty</th>
                    <th scope="col">Unit Price</th>
                    <th scope="col">Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(invoiceOrder.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td>{it.name}</td>
                      <td className="mono">{it.quantity}</td>
                      <td className="mono">{formatCurrency(it.price, invoiceOrder.currency)}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {formatCurrency(Number(it.price) * Number(it.quantity), invoiceOrder.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mono" style={{ display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'flex-end', fontSize: '0.86rem', marginBottom: '16px' }}>
              {invoiceOrder.originalAmount !== undefined && (
                <div>Pre-Discount Total: {formatCurrency(invoiceOrder.originalAmount, invoiceOrder.currency)}</div>
              )}
              {Number(invoiceOrder.discountAmount || 0) > 0 && (
                <div style={{ color: 'var(--success)' }}>
                  Coupon ({invoiceOrder.couponCode || 'PROMO'}): -{formatCurrency(invoiceOrder.discountAmount, invoiceOrder.currency)}
                </div>
              )}
              <div style={{ fontSize: '1.08rem', fontWeight: 700 }}>
                Net Amount Paid: {formatCurrency(invoiceOrder.totalAmount, invoiceOrder.currency)}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" onClick={() => window.print()} className="btn btn-primary btn-sm">
                <Printer size={14} aria-hidden="true" /> Print Invoice
              </button>
              <button type="button" onClick={() => setInvoiceOrder(null)} className="btn btn-secondary btn-sm">
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
};

export default OrdersPage;
