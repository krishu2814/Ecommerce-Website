import React from 'react';
import { useToast } from '../context/ToastContext';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

const Toast = () => {
  const { toasts, removeToast } = useToast();

  if (toasts.length === 0) return null;

  const getVisual = (type) => {
    switch (type) {
      case 'success':
        return {
          icon: <CheckCircle2 size={18} color="var(--success)" aria-hidden="true" />,
          color: 'var(--success)',
          role: 'status',
        };
      case 'warning':
        return {
          icon: <AlertTriangle size={18} color="var(--warning)" aria-hidden="true" />,
          color: 'var(--warning)',
          role: 'status',
        };
      case 'danger':
      case 'error':
        return {
          icon: <AlertCircle size={18} color="var(--danger)" aria-hidden="true" />,
          color: 'var(--danger)',
          role: 'alert',
        };
      default:
        return {
          icon: <Info size={18} color="var(--info)" aria-hidden="true" />,
          color: 'var(--info)',
          role: 'status',
        };
    }
  };

  return (
    <div
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: '24px',
        left: '24px',
        zIndex: 2500,
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        maxWidth: 'min(400px, calc(100vw - 48px))',
      }}
    >
      {toasts.map((toast) => {
        const meta = getVisual(toast.type);
        return (
          <div
            key={toast.id}
            role={meta.role}
            className="animate-enter"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              borderLeft: `4px solid ${meta.color}`,
              borderTop: '1px solid var(--border-medium)',
              borderRight: '1px solid var(--border-medium)',
              borderBottom: '1px solid var(--border-medium)',
              boxShadow: 'var(--shadow-lg)',
              fontSize: '0.88rem',
            }}
          >
            {meta.icon}
            <span style={{ flex: 1 }}>{toast.message}</span>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', minWidth: '24px', minHeight: '24px', justifyContent: 'center' }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default Toast;
