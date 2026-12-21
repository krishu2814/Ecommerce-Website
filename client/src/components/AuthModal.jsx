import React, { useState, useId } from 'react';
import { useAuth } from '../context/AuthContext';
import { X, Lock, Mail, User } from 'lucide-react';
import { useDialogModal } from '../hooks/useDialogModal';

const AuthModal = () => {
  const { isAuthModalOpen, authModalMode, closeAuthModal, openAuthModal, signin, signup } = useAuth();
  const dialogRef = useDialogModal(isAuthModalOpen, closeAuthModal, { lightDismiss: true });

  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const roleHintId = useId();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [loading, setLoading] = useState(false);

  const isSignIn = authModalMode === 'signin';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    if (isSignIn) {
      await signin(email, password);
    } else {
      await signup({ name, email, password, role });
    }
    setLoading(false);
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="native-modal"
      aria-labelledby="auth-modal-title"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '22px', gap: '12px' }}>
        <div>
          <span className="badge badge-info" style={{ marginBottom: '8px' }}>
            Auth-Service · JWT
          </span>
          <h1 id="auth-modal-title" style={{ fontSize: '1.45rem' }}>
            {isSignIn ? 'Sign in to NexStore' : 'Create your account'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', marginTop: '4px' }}>
            {isSignIn
              ? 'Access orders, notifications, policy-grounded refunds & saved AI sessions.'
              : 'Register as a customer or storefront vendor in seconds.'}
          </p>
        </div>

        <button
          type="button"
          onClick={closeAuthModal}
          className="btn btn-ghost btn-sm"
          aria-label="Close authentication modal"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {!isSignIn && (
          <div className="field-group">
            <label className="field-label" htmlFor={nameId}>
              Full name <span aria-hidden="true">*</span>
            </label>
            <div style={{ position: 'relative' }}>
              <User size={16} aria-hidden="true" style={{ position: 'absolute', left: '14px', top: '13px', color: 'var(--text-muted)' }} />
              <input
                id={nameId}
                name="name"
                type="text"
                required
                autoComplete="name"
                placeholder="Priya Sharma"
                className="input-field"
                style={{ paddingLeft: '40px' }}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="field-group">
          <label className="field-label" htmlFor={emailId}>
            Email address <span aria-hidden="true">*</span>
          </label>
          <div style={{ position: 'relative' }}>
            <Mail size={16} aria-hidden="true" style={{ position: 'absolute', left: '14px', top: '13px', color: 'var(--text-muted)' }} />
            <input
              id={emailId}
              name="email"
              type="email"
              required
              autoComplete="email"
              spellCheck={false}
              autoCapitalize="none"
              placeholder="you@example.com"
              className="input-field"
              style={{ paddingLeft: '40px' }}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus={isSignIn}
            />
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor={passwordId}>
            Password <span aria-hidden="true">*</span>
          </label>
          <div style={{ position: 'relative' }}>
            <Lock size={16} aria-hidden="true" style={{ position: 'absolute', left: '14px', top: '13px', color: 'var(--text-muted)' }} />
            <input
              id={passwordId}
              name="password"
              type="password"
              required
              minLength={6}
              autoComplete={isSignIn ? 'current-password' : 'new-password'}
              placeholder="Minimum 6 characters"
              className="input-field"
              style={{ paddingLeft: '40px' }}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        {!isSignIn && (
          <fieldset style={{ border: 'none', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <legend className="field-label">Account type</legend>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }} aria-describedby={roleHintId}>
              {[
                { id: 'customer', label: 'Customer', sub: 'Shop, orders & instant returns' },
                { id: 'vendor', label: 'Vendor', sub: 'Manage stock & warehouse desk' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={role === opt.id}
                  onClick={() => setRole(opt.id)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    textAlign: 'left',
                    border: `1.5px solid ${role === opt.id ? 'var(--accent-primary)' : 'var(--border-medium)'}`,
                    background: role === opt.id ? 'var(--success-bg)' : 'var(--bg-tertiary)',
                  }}
                >
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>{opt.label}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{opt.sub}</div>
                </button>
              ))}
            </div>
            <p id={roleHintId} style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Security rule: Admin accounts cannot be self-registered via public signup and must be promoted via Auth-Service.
            </p>
          </fieldset>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary btn-lg"
          style={{ width: '100%', marginTop: '6px' }}
        >
          {loading ? 'Authenticating...' : isSignIn ? 'Sign In' : 'Create Account'}
        </button>
      </form>

      <div style={{ marginTop: '18px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
        {isSignIn ? (
          <>
            New to NexStore?{' '}
            <button
              type="button"
              onClick={() => openAuthModal('signup')}
              style={{ color: 'var(--accent-primary)', fontWeight: 700 }}
            >
              Create an account
            </button>
          </>
        ) : (
          <>
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              style={{ color: 'var(--accent-primary)', fontWeight: 700 }}
            >
              Sign In
            </button>
          </>
        )}
      </div>
    </dialog>
  );
};

export default AuthModal;
