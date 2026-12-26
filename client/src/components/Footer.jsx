import React from 'react';
import { ShoppingBag, ShieldCheck, Truck, Headphones } from 'lucide-react';

const Footer = ({ onNavigate }) => {
  return (
    <footer
      style={{
        background: 'var(--bg-secondary)',
        borderTop: '1px solid var(--border-subtle)',
        padding: '44px 20px 24px',
        color: 'var(--text-secondary)',
        marginTop: 'auto',
      }}
    >
      <div style={{ maxWidth: '1340px', margin: '0 auto' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '32px',
            marginBottom: '32px',
          }}
        >
          {/* Brand Description */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ShoppingBag size={17} aria-hidden="true" />
              </div>
              <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Nex<span className="coral-text">Store</span>
              </span>
            </div>
            <p style={{ fontSize: '0.84rem', lineHeight: 1.65, color: 'var(--text-muted)' }}>
              Curated electronics, wireless audio, footwear, and everyday essentials designed for modern living — backed by verified buyer reviews, encrypted checkout, and transparent 7-day returns.
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('support-studio')}
                className="btn btn-secondary btn-sm"
                style={{ marginTop: '14px' }}
              >
                <ShieldCheck size={14} aria-hidden="true" /> Help &amp; Return Policy
              </button>
            )}
          </div>

          {/* Customer Care */}
          <div>
            <h2 style={{ fontSize: '0.92rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Headphones size={15} color="var(--accent-primary)" aria-hidden="true" /> Customer Care
            </h2>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.84rem' }}>
              <li>
                <button type="button" onClick={() => onNavigate?.('catalog')} className="btn btn-ghost btn-sm" style={{ padding: '2px 0', minHeight: 'auto' }}>
                  Shop All Collections
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate?.('orders')} className="btn btn-ghost btn-sm" style={{ padding: '2px 0', minHeight: 'auto' }}>
                  Track Your Orders
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate?.('returns')} className="btn btn-ghost btn-sm" style={{ padding: '2px 0', minHeight: 'auto' }}>
                  Returns &amp; Courier Pickup
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate?.('support-studio')} className="btn btn-ghost btn-sm" style={{ padding: '2px 0', minHeight: 'auto' }}>
                  24/7 Return Policy Center
                </button>
              </li>
            </ul>
          </div>

          {/* Shopping Guarantees */}
          <div>
            <h2 style={{ fontSize: '0.92rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Truck size={15} color="var(--accent-coral)" aria-hidden="true" /> Store Guarantees
            </h2>
            <ul style={{ listStyle: 'none', fontSize: '0.84rem', lineHeight: 1.9, color: 'var(--text-muted)' }}>
              <li>Free Shipping on Orders ₹999+</li>
              <li>7-Day Instant Refunds on Eligible Items Under ₹500</li>
              <li>Secure Cards, UPI, NetBanking &amp; Cash on Delivery</li>
              <li>Live Stock Availability &amp; Back-in-Stock Alerts</li>
            </ul>
          </div>
        </div>

        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: '18px',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
          }}
        >
          <span>© {new Date().getFullYear()} NexStore. All rights reserved.</span>
          <span>Encrypted Payments · 7-Day Returns · Verified Reviews</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
