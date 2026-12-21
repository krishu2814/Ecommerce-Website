import React, { useState, useEffect, useId } from 'react';
import { X, Trash2, Plus, Minus, ArrowRight, ShoppingBag, Tag, ShieldCheck, Sparkles } from 'lucide-react';
import api from '../services/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useDialogModal } from '../hooks/useDialogModal';
import { formatCurrency } from '../utils/currency';

const CartDrawer = ({ onNavigateToCheckout }) => {
  const {
    cartItems,
    isDrawerOpen,
    setIsDrawerOpen,
    updateQuantity,
    removeFromCart,
    subtotal,
    discountAmount,
    estimatedTax,
    shipping,
    finalTotal,
    coupon,
    applyCoupon,
    removeCoupon,
  } = useCart();

  const { isAuthenticated, openAuthModal } = useAuth();
  const dialogRef = useDialogModal(isDrawerOpen, () => setIsDrawerOpen(false), { lightDismiss: true });
  const couponId = useId();
  const [couponInput, setCouponInput] = useState('');
  const [availableCoupons, setAvailableCoupons] = useState([]);

  useEffect(() => {
    if (!isDrawerOpen || !isAuthenticated) {
      setAvailableCoupons([]);
      return;
    }
    api
      .get('/coupons')
      .then((res) => {
        setAvailableCoupons(Array.isArray(res.data?.data) ? res.data.data : []);
      })
      .catch(() => {});
  }, [isDrawerOpen, isAuthenticated]);

  const handleApplyCoupon = (e) => {
    e.preventDefault();
    applyCoupon(couponInput);
    setCouponInput('');
  };

  const handleProceedCheckout = () => {
    setIsDrawerOpen(false);
    if (!isAuthenticated) {
      openAuthModal('signin');
    } else {
      onNavigateToCheckout();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="native-drawer"
      aria-labelledby="cart-drawer-title"
    >
      <div
        style={{
          padding: '18px 22px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ShoppingBag size={20} color="var(--accent-primary)" aria-hidden="true" />
          <h1 id="cart-drawer-title" style={{ fontSize: '1.12rem' }}>
            Shopping Bag
          </h1>
          <span className="badge badge-neutral mono">{cartItems.length}</span>
        </div>
        <button
          type="button"
          onClick={() => setIsDrawerOpen(false)}
          className="btn btn-ghost btn-sm"
          aria-label="Close shopping bag"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {cartItems.length === 0 ? (
          <div style={{ margin: 'auto 0', textAlign: 'center', padding: '24px' }}>
            <ShoppingBag size={40} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} aria-hidden="true" />
            <h2 style={{ fontSize: '1.05rem', marginBottom: '6px' }}>Your bag is empty</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '18px' }}>
              Add hardware, gear, or accessories to test the distributed checkout Saga.
            </p>
            <button type="button" onClick={() => setIsDrawerOpen(false)} className="btn btn-primary btn-sm">
              Browse Catalog
            </button>
          </div>
        ) : (
          cartItems.map((item) => (
            <div
              key={item.productId}
              className="surface-card"
              style={{ display: 'flex', gap: '12px', padding: '12px' }}
            >
              <img
                src={item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200'}
                alt={item.name}
                style={{ width: '64px', height: '64px', objectFit: 'cover', borderRadius: 'var(--radius-sm)', flexShrink: 0 }}
              />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <span style={{ fontSize: '0.88rem', fontWeight: 600, lineHeight: 1.25 }}>{item.name}</span>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.productId)}
                    aria-label={`Remove ${item.name}`}
                    className="btn btn-ghost btn-sm"
                    style={{ width: '28px', minHeight: '28px', padding: 0, color: 'var(--danger)' }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontWeight: 700, fontSize: '0.94rem' }}>
                    {formatCurrency(item.price * item.quantity)}
                  </span>

                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: 'var(--bg-tertiary)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '2px 6px',
                    }}
                  >
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${item.name}`}
                      onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                      style={{ padding: '4px' }}
                    >
                      <Minus size={13} aria-hidden="true" />
                    </button>
                    <span className="mono" style={{ fontSize: '0.84rem', fontWeight: 700, minWidth: '18px', textAlign: 'center' }}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${item.name}`}
                      onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                      style={{ padding: '4px' }}
                    >
                      <Plus size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {cartItems.length > 0 && (
        <div
          style={{
            padding: '18px 20px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-tertiary)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {/* Free Shipping Progress Meter */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.76rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
              <span>
                {subtotal >= 999
                  ? 'Free shipping unlocked (Orders ≥ ₹999)'
                  : `Add ${formatCurrency(Math.max(0, 999 - subtotal))} more for FREE shipping`}
              </span>
              <span className="mono" style={{ fontWeight: 700, color: subtotal >= 999 ? 'var(--success)' : 'var(--text-primary)' }}>
                {Math.min(100, Math.round((subtotal / 999) * 100))}%
              </span>
            </div>
            <progress
              value={Math.min(subtotal, 999)}
              max={999}
              aria-label="Free shipping threshold progress"
              style={{ width: '100%', height: '6px', borderRadius: '999px' }}
            />
          </div>

          <form onSubmit={handleApplyCoupon} style={{ display: 'flex', gap: '8px' }}>
            <label htmlFor={couponId} className="visually-hidden">
              Promo coupon code
            </label>
            <div style={{ position: 'relative', flex: 1 }}>
              <Tag size={15} aria-hidden="true" style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-muted)' }} />
              <input
                id={couponId}
                type="text"
                placeholder="Promo code (e.g. SAVE20)"
                spellCheck={false}
                className="input-field"
                style={{ paddingLeft: '34px', minHeight: '38px', fontSize: '0.84rem' }}
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-secondary btn-sm">
              Apply
            </button>
          </form>

          {availableCoupons.length > 0 && !coupon && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Sparkles size={11} aria-hidden="true" /> Tap an active promo to apply:
              </span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {availableCoupons.slice(0, 4).map((c) => {
                  const eligible = !c.minOrderValue || subtotal >= Number(c.minOrderValue);
                  return (
                    <button
                      key={c._id || c.code}
                      type="button"
                      disabled={!eligible}
                      onClick={() => applyCoupon(c.code)}
                      className="btn btn-secondary btn-sm mono"
                      style={{ fontSize: '0.7rem', borderRadius: 'var(--radius-full)', opacity: eligible ? 1 : 0.55 }}
                      title={
                        c.minOrderValue
                          ? `Min spend ₹${c.minOrderValue}`
                          : 'Click to apply promo code'
                      }
                    >
                      {c.code} · {c.discountType === 'FLAT' ? `₹${c.discountValue} off` : `${c.discountValue}% off`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {coupon && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '7px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--success-bg)',
                color: 'var(--success)',
                fontSize: '0.8rem',
              }}
            >
              <span>
                Applied <strong className="mono">{coupon.code}</strong> (-{formatCurrency(coupon.discountAmount)})
              </span>
              <button type="button" onClick={removeCoupon} aria-label="Remove coupon" style={{ color: 'var(--danger)' }}>
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="mono" style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{formatCurrency(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                <span>Discount</span>
                <span>-{formatCurrency(discountAmount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Estimated GST (8%)</span>
              <span>{formatCurrency(estimatedTax)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Shipping (Free ≥ ₹999)</span>
              <span>{shipping === 0 ? 'FREE' : formatCurrency(shipping)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-medium)', paddingTop: '8px', marginTop: '4px', fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              <span>Total</span>
              <span>{formatCurrency(finalTotal)}</span>
            </div>
          </div>

          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShieldCheck size={13} color="var(--accent-primary)" aria-hidden="true" />
            <span>Partial refunds are automatically prorated on net coupon-adjusted spend.</span>
          </div>

          <button type="button" onClick={handleProceedCheckout} className="btn btn-primary btn-lg" style={{ width: '100%' }}>
            Proceed to Checkout <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </dialog>
  );
};

export default CartDrawer;
