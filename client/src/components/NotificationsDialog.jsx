import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Bell, X, RefreshCw, Mail, CheckCircle2, AlertTriangle, ShieldAlert, Package, Radio, BellRing } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useCustomerPrefs } from '../context/CustomerPrefsContext';
import { useDialogModal } from '../hooks/useDialogModal';
import { formatDate } from '../utils/currency';

const API_BASE = import.meta.env.VITE_API_GATEWAY_URL || import.meta.env.VITE_API_BASE_URL || '/api';

const TYPE_META = {
  BACK_IN_STOCK: { cls: 'badge-success', icon: BellRing, label: 'Back in Stock', toastType: 'success' },
  REFUND_PROCESSED: { cls: 'badge-success', icon: CheckCircle2, label: 'Refund Processed', toastType: 'success' },
  REFUND_ESCALATED: { cls: 'badge-warning', icon: ShieldAlert, label: 'Escalated to Review', toastType: 'warning' },
  REFUND_DENIED: { cls: 'badge-danger', icon: AlertTriangle, label: 'Refund Denied', toastType: 'error' },
  ORDER_CONFIRMED: { cls: 'badge-success', icon: Package, label: 'Order Confirmed', toastType: 'success' },
  ORDER_DELIVERED: { cls: 'badge-info', icon: Package, label: 'Order Delivered', toastType: 'info' },
  RETURN_REQUESTED: { cls: 'badge-info', icon: Mail, label: 'Return Requested', toastType: 'info' },
  PAYMENT_FAILED: { cls: 'badge-danger', icon: AlertTriangle, label: 'Payment Failed', toastType: 'error' },
};

const parseSseBlock = (rawBlock) => {
  const lines = rawBlock.split(/\r?\n/);
  let eventName = 'message';
  const dataLines = [];
  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (dataLines.length === 0) return null;
  try {
    return { event: eventName, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return { event: eventName, data: dataLines.join('\n') };
  }
};

const NotificationsDialog = ({ isOpen, onClose, onCountUpdate }) => {
  const { token, isAuthenticated, openAuthModal } = useAuth();
  const { addToast } = useToast();
  const { markProductRestocked } = useCustomerPrefs();
  const dialogRef = useDialogModal(isOpen, onClose, { lightDismiss: true });

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [streamStatus, setStreamStatus] = useState('disconnected'); // 'live' | 'connecting' | 'disconnected'
  const seenIdsRef = useRef(new Set());

  const syncList = useCallback(
    (list) => {
      list.forEach((n) => {
        if (n?._id) seenIdsRef.current.add(String(n._id));
      });
      setNotifications(list);
      onCountUpdate?.(list.length);
    },
    [onCountUpdate]
  );

  const fetchNotifications = useCallback(
    async ({ showSpinner = false } = {}) => {
      if (!isAuthenticated) {
        setNotifications([]);
        seenIdsRef.current = new Set();
        onCountUpdate?.(0);
        return;
      }

      if (showSpinner) setLoading(true);
      setError('');
      try {
        const res = await api.get('/notifications/my-notifications');
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        syncList(list);
      } catch (err) {
        if (showSpinner) {
          setError(err?.response?.data?.message || 'Unable to load event notifications from Notification-Service.');
        }
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [isAuthenticated, onCountUpdate, syncList]
  );

  // Initial fetch & drawer open refresh
  useEffect(() => {
    if (isAuthenticated) {
      fetchNotifications({ showSpinner: isOpen });
    } else {
      setNotifications([]);
      seenIdsRef.current = new Set();
      setStreamStatus('disconnected');
      onCountUpdate?.(0);
    }
  }, [isAuthenticated, isOpen, fetchNotifications, onCountUpdate]);

  // Persistent Authenticated Server-Sent Events (SSE) Stream via Fetch ReadableStream
  useEffect(() => {
    if (!isAuthenticated || !token) {
      setStreamStatus('disconnected');
      return undefined;
    }

    let cancelled = false;
    let reconnectTimer = null;
    let activeController = null;
    let attempt = 0;

    const handleSseEvent = (evt) => {
      if (!evt) return;
      if (evt.event === 'connected') {
        setStreamStatus('live');
        attempt = 0;
        return;
      }

      if (evt.event === 'restock' && evt.data?.productId) {
        markProductRestocked(evt.data.productId);
        return;
      }

      if (evt.event === 'notification' && evt.data) {
        const item = evt.data;
        const id = item._id ? String(item._id) : null;
        if (id && seenIdsRef.current.has(id)) return;
        if (id) seenIdsRef.current.add(id);

        setNotifications((prev) => {
          const next = [item, ...prev];
          onCountUpdate?.(next.length);
          return next;
        });

        const meta = TYPE_META[item.type] || { toastType: 'info' };
        addToast(item.subject || 'New live store alert received', meta.toastType, 5500);
      }
    };

    const connectStream = async () => {
      if (cancelled) return;
      setStreamStatus('connecting');
      activeController = new AbortController();

      try {
        const res = await fetch(`${API_BASE.replace(/\/$/, '')}/notifications/stream`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: activeController.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error(`SSE HTTP ${res.status}`);
        }

        setStreamStatus('live');
        attempt = 0;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            handleSseEvent(parseSseBlock(block));
          }
        }
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setStreamStatus('connecting');
        const delayMs = Math.min(15000, 3000 * Math.pow(2, attempt));
        attempt += 1;
        reconnectTimer = setTimeout(connectStream, delayMs);
      }
    };

    connectStream();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (activeController) activeController.abort();
      setStreamStatus('disconnected');
    };
  }, [isAuthenticated, token, addToast, markProductRestocked, onCountUpdate]);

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
              <Radio
                size={11}
                color={streamStatus === 'live' ? 'var(--success)' : streamStatus === 'connecting' ? 'var(--warning)' : 'var(--text-muted)'}
                aria-hidden="true"
              />
              {streamStatus === 'live'
                ? 'Live SSE + RabbitMQ Push Connected'
                : streamStatus === 'connecting'
                  ? 'Connecting SSE event stream...'
                  : 'RabbitMQ feed from Notification-Service'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => fetchNotifications({ showSpinner: true })}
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
              Stream real-time Server-Sent Events for back-in-stock restocks, order confirmation, and refund decisions.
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
              Connected via SSE! Subscribe to restock alerts or place an order to see instant push notifications arrive here.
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
                  {n.content ? n.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220) : ''}
                </p>
                {(n.orderId || n.productId) && (
                  <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {n.orderId ? `Order: ${n.orderId}` : `Product: ${n.productId}`}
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
