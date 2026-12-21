import React from 'react';
import { ShoppingBag, ShieldCheck, Cpu, Radio } from 'lucide-react';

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
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '32px',
            marginBottom: '32px',
          }}
        >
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
            <p style={{ fontSize: '0.84rem', lineHeight: 1.6, color: 'var(--text-muted)' }}>
              Event-driven 11-microservice commerce platform pairing probabilistic LLM + Hybrid RAG reasoning with deterministic backend refund guardrails and Human-in-the-Loop controls.
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('support-studio')}
                className="btn btn-secondary btn-sm"
                style={{ marginTop: '14px' }}
              >
                <ShieldCheck size={14} aria-hidden="true" /> Open Support &amp; Policy Studio
              </button>
            )}
          </div>

          <div>
            <h2 style={{ fontSize: '0.92rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Radio size={15} color="var(--accent-primary)" aria-hidden="true" /> Active Service Mesh
            </h2>
            <ul style={{ listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {[
                'ApiGateway · 5014',
                'Product · 5009',
                'Cart · 5010',
                'Auth · 5011',
                'Order · 5012',
                'Payment · 5013',
                'Notification · 5015',
                'Inventory · 5016',
                'Review · 5017',
                'AI-Service · 5018',
                'Refund · 5019',
              ].map((svc) => (
                <li
                  key={svc}
                  className="mono"
                  style={{
                    fontSize: '0.72rem',
                    padding: '4px 9px',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {svc}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 style={{ fontSize: '0.92rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Cpu size={15} color="var(--accent-coral)" aria-hidden="true" /> Production Guardrails
            </h2>
            <ul style={{ listStyle: 'none', fontSize: '0.84rem', lineHeight: 1.85, color: 'var(--text-muted)' }}>
              <li>Deterministic Refund Engine (&lt; ₹500 &amp; ≤ 7 days)</li>
              <li>Hybrid BM25 + N-gram RRF Policy Citations (v2026.1)</li>
              <li>Human-in-the-Loop Queue &amp; PII-Redacted Audit Logs</li>
              <li>RabbitMQ Idempotent Saga &amp; Non-Damaged Restock</li>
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
          <span>© {new Date().getFullYear()} NexStore Distributed Commerce Platform</span>
          <span>Built with React 19 · Vite · Express · MongoDB · Redis · RabbitMQ</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
