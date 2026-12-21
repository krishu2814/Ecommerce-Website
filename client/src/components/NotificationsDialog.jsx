import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Bell, X, RefreshCw, Mail, CheckCircle2, AlertTriangle, ShieldAlert, Package, Radio } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDialogModal } from '../hooks/useDialogModal';
import { formatDate } from '../utils/currency';

const TYPE_META = {
  REFUND_PROCESSED: { cls: 'badge-success', icon: CheckCircle2, label: 'Refund Processed', toastType: 'success' },
  REFUND_ESCALATED: { cls: 'badge-warning', icon: ShieldAlert, label: 'Escalated to Review', toastType: 'warning' },
  REFUND_DENIED: { cls: 'badge-danger', icon: AlertTriangle, label: 'Refund Denied', toastType: 'error' },
  ORDER_CONFIRMED: { cls: 'badge-success', icon: Package, label: 'Order Confirmed', toastType: 'success' },
  ORDER_DELIVERED: { cls: 'badge-info', icon: Package, label: 'Order Delivered', toastType: 'info' },
  RETURN_REQUESTED: { cls: 'badge-info', icon: Mail, label: 'Return Requested', toastType: 'info' },
  PAYMENT_FAILED: { cls: 'badge-danger', icon: AlertTriangle, label: 'Payment Failed', toastType: 'error' },
};

const NotificationsDialog = ({ isOpen, onClose, onCountUpdate }) => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { addToast } = useToast();
  const dialogRef = useDialogModal(isOpen, onClose, { lightDismiss: true });

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const seenIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  const fetchNotifications = useCallback(
    async ({ notifyNew = false, showSpinner = false } = {}) => {
      if (!isAuthenticated) {
        setNotifications([]);
        seenIdsRef.current = new Set();
        initializedRef.current = false;
        onCountUpdate?.(0);
        return;
      }

      if (showSpinner) setLoading(true);
      setError('');

      try {
        const res = await api.get('/notifications/my-notifications');
        const list = Array.isArray(res.data?.data) ? res.data.data : [];

        if (notifyNew && initializedRef.current) {
          const fresh = list.filter((n) => n._id && !seenIdsRef.current.has(n._id));
          for (const item of fresh.slice(0, 2)) {
            const meta = TYPE_META[item.type] || { toastType: 'info' };
            addToast(`Notification: ${item.subject}`, meta.toastType, 5000);
          }
        }

        list.forEach((n) => {
          if (n._id) seenIdsRef.current.add(n._id);
        });
        initializedRef.current = true;
        setNotifications(list);
        onCountUpdate?.(list.length);
      } catch (err) {
        if (showSpinner) {
          setError(err?.response?.data?.message || 'Unable to load event notifications from Notification-Service.');
        }
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [isAuthenticated, onCountUpdate, addToast]
  );

  // Initial fetch & drawer open refresh
  useEffect(() => {
    if (isAuthenticated) {
      fetchNotifications({ notifyNew: false, showSpinner: isOpen });
    } else {
      setNotifications([]);
      seenIdsRef.current = new Set();
      initializedRef.current = false;
      onCountUpdate?.(0);
    }
  }, [isAuthenticated, isOpen, fetchNotifications, onCountUpdate]);

  // Visibility-aware background poll every 18s for live RabbitMQ notification arrival
  useEffect(() => {
    if (!isAuthenticated) return undefined;

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications({ notifyNew: true, showSpinner: false });
      }
    }, 18000);

    return () => clearInterval(timer);
  }, [isAuthenticated, fetchNotifications]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="native-drawer"
      aria-labelledby="notifications-dialog-title"
    >
      <div
        style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Bell size={20} color="var(--accent-primary)" aria-hidden="true" />
          <div>
            <h1 id="notifications-dialog-title" style={{ fontSize: '1.1rem' }}>
              Event Notifications
            </h1>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Radio size={11} color="var(--success)" aria-hidden="true" />
              Live RabbitMQ feed from Notification-Service
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => fetchNotifications({ notifyNew: false, showSpinner: true })}
              className="btn btn-ghost btn-sm"
              disabled={loading}
              aria-label="Refresh notifications"
            >
              <RefreshCw size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm"
            aria-label="Close notifications drawer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {!isAuthenticated ? (
          <div className="surface-card" style={{ padding: '28px 20px', textAlign: 'center' }}>
            <Bell size={34} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} aria-hidden="true" />
            <h2 style={{ fontSize: '1rem', marginBottom: '6px' }}>Sign in to view notifications</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              Receive real-time alerts for order confirmation, delivery, and policy-grounded refund decisions.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                onClose();
                openAuthModal('signin');
              }}
            >
              Sign In
            </button>
          </div>
        ) : loading ? (
          <div className="surface-card" style={{ padding: '20px', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Fetching notification events...
          </div>
        ) : error ? (
          <div className="surface-card" style={{ padding: '18px', borderLeft: '4px solid var(--danger)', fontSize: '0.86rem' }}>
            {error}
          </div>
        ) : notifications.length === 0 ? (
          <div className="surface-card" style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <Mail size={32} color="var(--text-muted)" style={{ margin: '0 auto 10px' }} aria-hidden="true" />
            <p style={{ fontSize: '0.88rem' }}>
              No notifications yet. Place an order or submit a refund request to see live alerts appear here automatically.
            </p>
          </div>
        ) : (
          notifications.map((n) => {
            const meta = TYPE_META[n.type] || { cls: 'badge-neutral', icon: Mail, label: n.type || 'EVENT' };
            const Icon = meta.icon;
            return (
              <article
                key={n._id}
                className="surface-card"
                style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className={`badge ${meta.cls}`}>
                    <Icon size={12} aria-hidden="true" /> {meta.label}
                  </span>
                  <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {formatDate(n.createdAt, true)}
                  </span>
                </div>
                <h2 style={{ fontSize: '0.92rem' }}>{n.subject}</h2>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {n.content}
                </p>
                {n.orderId && (
                  <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Order: {n.orderId}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </dialog>
  );
};

export default NotificationsDialog;
