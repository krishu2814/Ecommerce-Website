import React, { useState, useEffect } from 'react';
import { Package, RotateCcw, ShieldCheck, Clock, Database } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, daysSince } from '../utils/currency';

const DEFAULT_DEMO_ORDERS = [
  {
    _id: 'ORD-DEMO-449',
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    deliveredAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    orderStatus: 'DELIVERED',
    paymentMethod: 'CARD',
    currency: 'INR',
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
    totalAmount: 8995,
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

  const [orders, setOrders] = useState([]);
  const [source, setSource] = useState('demo'); // 'live' | 'demo'
  const [loading, setLoading] = useState(false);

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
      } catch (err) {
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '1.75rem' }}>Orders &amp; Saga Lifecycle</h1>
            <span className="badge badge-neutral mono">
              <Database size={12} aria-hidden="true" /> {source === 'live' ? 'Live Order-Service' : 'Preview Sample'}
            </span>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '4px' }}>
            Inspect delivery windows, coupon-prorated totals, or launch a Policy-Grounded refund evaluation on any order.
          </p>
        </div>

        <button type="button" onClick={onContinueShopping} className="btn btn-secondary btn-sm">
          Continue Shopping
        </button>
      </div>

      {loading ? (
        <div className="surface-card" style={{ padding: '24px', color: 'var(--text-secondary)' }}>
          Loading orders from Order-Service...
        </div>
      ) : orders.length === 0 ? (
        <div className="surface-card" style={{ padding: '54px 20px', textAlign: 'center' }}>
          <Package size={44} color="var(--text-muted)" style={{ margin: '0 auto 14px' }} aria-hidden="true" />
          <h2 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>No orders placed yet</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '18px' }}>
            Explore the catalog and complete checkout to track live microservice Saga events here.
          </p>
          <button type="button" onClick={onContinueShopping} className="btn btn-primary">
            Start Shopping
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {orders.map((order) => {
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
    </div>
  );
};

export default OrdersPage;
