import React, { useState, useEffect, useRef, useId } from 'react';
import {
  Sparkles,
  Send,
  X,
  Bot,
  User,
  ChevronDown,
  ChevronUp,
  Plus,
  RefreshCw,
  History,
  Trash2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import api from '../services/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useDialogModal } from '../hooks/useDialogModal';
import { formatCurrency } from '../utils/currency';

const MODE_PROMPTS = {
  shopping: [
    'Find wireless headphones or accessories under ₹3000',
    'Show me top-rated backpacks',
    'Check my shopping cart items',
  ],
  support: [
    'Explain instant refund rules under ₹500',
    'Are COD orders eligible for automatic refunds?',
    'Check refund policy for damaged items delivered yesterday',
  ],
};

const AIAssistantModal = ({ isOpen, onClose, initialContext = null, onOpenSupportStudio }) => {
  const { addToCart } = useCart();
  const { isAuthenticated } = useAuth();
  const dialogRef = useDialogModal(isOpen, onClose, { lightDismiss: true });
  const inputId = useId();

  const [agentMode, setAgentMode] = useState('support'); // 'support' | 'shopping'
  const [sessionId, setSessionId] = useState(() => `sess-${Date.now()}`);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Hello! Switch between **Support & Refunds** (RAG policy citations + deterministic refund guardrails) or **Shopping Assistant** (catalog search & warehouse inventory tools).',
      thoughtProcess: [],
      recommendedProducts: [],
      citations: [],
      ruleEvaluations: [],
      strippedInvalidCitations: [],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [expandedThoughts, setExpandedThoughts] = useState({});
  const [savedSessions, setSavedSessions] = useState([]);
  const [showSessions, setShowSessions] = useState(false);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (initialContext?.mode) {
      setAgentMode(initialContext.mode);
    }
    if (initialContext?.prompt) {
      setInputMessage(initialContext.prompt);
    }
  }, [initialContext]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (!isOpen || !isAuthenticated) return;
    api
      .get('/ai/agent/sessions?limit=8')
      .then((res) => {
        setSavedSessions(res.data?.data?.sessions || []);
      })
      .catch(() => {});
  }, [isOpen, isAuthenticated]);

  const handleLoadSession = async (id) => {
    try {
      const res = await api.get(`/ai/agent/sessions/${id}`);
      const sess = res.data?.data?.session;
      if (sess && Array.isArray(sess.messages)) {
        setSessionId(sess.sessionId || id);
        setMessages(
          sess.messages.map((m) => ({
            role: m.role,
            content: m.content,
            thoughtProcess: [],
            recommendedProducts: [],
            citations: [],
            ruleEvaluations: [],
            timestamp: '',
          }))
        );
        setShowSessions(false);
      }
    } catch {
      // Ignore load error gracefully
    }
  };

  const handleDeleteSession = async (id) => {
    try {
      await api.delete(`/ai/agent/sessions/${id}`);
      setSavedSessions((prev) => prev.filter((s) => (s.sessionId || s._id) !== id));
    } catch {
      // Ignore delete error
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputMessage.trim() || loading) return;

    const userText = inputMessage.trim();
    setInputMessage('');

    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        content: userText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setLoading(true);

    if (agentMode === 'support') {
      try {
        const res = await api.post('/ai/support/chat', { message: userText, sessionId });
        if (res.data?.success && res.data?.data) {
          const data = res.data.data;
          const thoughtProcess = (data.toolsUsed || []).map((t) => `Tool '${t.toolName}' -> ${t.status}`);
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              content: data.reply || 'Support evaluation complete.',
              decision: data.decision,
              citations: data.citations || [],
              ruleEvaluations: data.ruleEvaluations || [],
              strippedInvalidCitations: data.strippedInvalidCitations || [],
              thoughtProcess,
              recommendedProducts: [],
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
          setLoading(false);
          return;
        }
      } catch (err) {
        const errMsg =
          err?.response?.status === 401
            ? 'Sign in to evaluate personal orders or refunds. Note: Public RAG rulebook search works anytime in Support & Policy Studio.'
            : err?.response?.data?.message || 'Support agent unavailable. Failed closed without executing any refund.';
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: errMsg,
            thoughtProcess: ['Support call failed closed safely.'],
            recommendedProducts: [],
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        setLoading(false);
        return;
      }
    }

    try {
      const res = await api.post('/ai/agent/chat', { message: userText, sessionId });
      if (res.data?.success && res.data?.data) {
        const agentData = res.data.data;
        const toolsUsed = agentData.toolsUsed || [];
        const thoughtProcess =
          toolsUsed.length > 0
            ? toolsUsed.map((t) => `Called '${t.toolName}' (${JSON.stringify(t.args || {})})`)
            : [`Direct ReAct reasoning via ${agentData.model || 'LLM'}`];

        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: agentData.reply || agentData.response || 'Completed.',
            thoughtProcess,
            recommendedProducts: agentData.recommendedProducts || [],
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        setLoading(false);
        return;
      }
    } catch (apiErr) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: apiErr?.response?.data?.message || 'AI Shopping Assistant could not reach the backend service.',
          thoughtProcess: ['Service unavailable.'],
          recommendedProducts: [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleResetSession = () => {
    setSessionId(`sess-${Date.now()}`);
    setMessages((prev) => [prev[0]]);
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="native-drawer"
      aria-labelledby="ai-copilot-title"
    >
      {/* Header */}
      <div
        style={{
          padding: '16px 20px',
          background: 'var(--bg-tertiary)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--accent-coral)',
              color: 'var(--accent-coral-ink)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Bot size={18} aria-hidden="true" />
          </div>
          <div>
            <h1 id="ai-copilot-title" style={{ fontSize: '1.02rem' }}>
              NexStore AI Copilot
            </h1>
            <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              Tools + Policy RAG · ReAct Loop
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '4px' }}>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setShowSessions((p) => !p)}
              className="btn btn-ghost btn-sm"
              aria-label="Toggle saved sessions"
              title="Saved chat sessions"
            >
              <History size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={handleResetSession}
            className="btn btn-ghost btn-sm"
            aria-label="Start new session"
            title="New conversation"
          >
            <RefreshCw size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm"
            aria-label="Close AI Copilot"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mode Switch */}
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          gap: '6px',
          background: 'var(--bg-secondary)',
        }}
      >
        <button
          type="button"
          onClick={() => setAgentMode('support')}
          className={`btn btn-sm ${agentMode === 'support' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ flex: 1 }}
        >
          <ShieldCheck size={14} aria-hidden="true" /> Support &amp; Refunds
        </button>
        <button
          type="button"
          onClick={() => setAgentMode('shopping')}
          className={`btn btn-sm ${agentMode === 'shopping' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ flex: 1 }}
        >
          <Sparkles size={14} aria-hidden="true" /> Shopping Agent
        </button>
      </div>

      {/* Optional Saved Sessions List */}
      {showSessions && savedSessions.length > 0 && (
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-tertiary)',
            maxHeight: '150px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Recent Persisted Sessions
          </div>
          {savedSessions.map((s) => {
            const sid = s.sessionId || s._id;
            return (
              <div key={sid} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => handleLoadSession(sid)}
                  className="btn btn-ghost btn-sm mono"
                  style={{ flex: 1, justifyContent: 'flex-start', fontSize: '0.74rem', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {sid}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSession(sid)}
                  className="btn btn-ghost btn-sm"
                  aria-label={`Delete session ${sid}`}
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Starter Prompt Chips */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', gap: '6px', overflowX: 'auto' }}>
        {MODE_PROMPTS[agentMode].map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => setInputMessage(prompt)}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.72rem', borderRadius: 'var(--radius-full)', flexShrink: 0 }}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px', background: 'var(--bg-primary)' }}>
        {messages.map((msg, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', maxWidth: '90%', flexDirection: msg.role === 'user' ? 'row-reverse' : 'row' }}>
              <span
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: 'var(--radius-full)',
                  background: msg.role === 'user' ? 'var(--bg-tertiary)' : 'var(--accent-primary)',
                  color: msg.role === 'user' ? 'var(--text-primary)' : 'var(--accent-primary-ink)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {msg.role === 'user' ? <User size={13} aria-hidden="true" /> : <Bot size={13} aria-hidden="true" />}
              </span>

              <div
                style={{
                  background: msg.role === 'user' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                  color: msg.role === 'user' ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                  padding: '10px 13px',
                  borderRadius: 'var(--radius-md)',
                  border: msg.role === 'user' ? 'none' : '1px solid var(--border-subtle)',
                  fontSize: '0.86rem',
                  lineHeight: 1.48,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {msg.content}
              </div>
            </div>

            {msg.decision && msg.decision !== 'INFO_ONLY' && (
              <div style={{ marginLeft: '34px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <span
                  className={`badge mono ${
                    msg.decision === 'AUTO_APPROVED' ? 'badge-success' : msg.decision === 'DENIED' ? 'badge-danger' : 'badge-warning'
                  }`}
                >
                  {msg.decision}
                </span>
              </div>
            )}

            {msg.citations?.length > 0 && (
              <div style={{ marginLeft: '34px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {msg.citations.map((c, cIdx) => (
                  <span key={cIdx} className="badge badge-info mono" title={c.title || ''}>
                    {c.policyId}
                  </span>
                ))}
              </div>
            )}

            {msg.strippedInvalidCitations?.length > 0 && (
              <div style={{ marginLeft: '34px' }}>
                <span className="badge badge-danger mono">
                  <AlertTriangle size={11} aria-hidden="true" /> Stripped: {msg.strippedInvalidCitations.join(', ')}
                </span>
              </div>
            )}

            {msg.ruleEvaluations?.length > 0 && (
              <div style={{ marginLeft: '34px', display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                {msg.ruleEvaluations.map((r, rIdx) => (
                  <span
                    key={rIdx}
                    className={`badge ${r.passed ? 'badge-success' : 'badge-warning'} mono`}
                    style={{ textTransform: 'none', fontSize: '0.68rem' }}
                  >
                    {r.passed ? 'PASS' : r.severity}: {r.rule}
                  </span>
                ))}
              </div>
            )}

            {msg.thoughtProcess?.length > 0 && (
              <div style={{ marginLeft: '34px' }}>
                <button
                  type="button"
                  onClick={() => setExpandedThoughts((p) => ({ ...p, [idx]: !p[idx] }))}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.74rem', color: 'var(--accent-primary)', fontWeight: 700 }}
                >
                  <span>{expandedThoughts[idx] ? 'Hide reasoning' : `Tool steps (${msg.thoughtProcess.length})`}</span>
                  {expandedThoughts[idx] ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
                </button>
                {expandedThoughts[idx] && (
                  <div style={{ marginTop: '6px', padding: '8px 10px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    {msg.thoughtProcess.map((s, sIdx) => (
                      <div key={sIdx}>• {typeof s === 'string' ? s : JSON.stringify(s)}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {msg.recommendedProducts?.length > 0 && (
              <div style={{ marginLeft: '34px', display: 'flex', gap: '8px', overflowX: 'auto', maxWidth: '90%' }}>
                {msg.recommendedProducts.map((p, pIdx) => (
                  <div key={pIdx} className="surface-card" style={{ minWidth: '150px', padding: '8px', fontSize: '0.78rem' }}>
                    <img
                      src={p.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200'}
                      alt={p.name}
                      style={{ width: '100%', height: '74px', objectFit: 'cover', borderRadius: 'var(--radius-sm)', marginBottom: '6px' }}
                    />
                    <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                    <div className="mono" style={{ fontWeight: 700, margin: '4px 0' }}>{formatCurrency(p.price)}</div>
                    <button type="button" onClick={() => addToCart(p, 1)} className="btn btn-primary btn-sm" style={{ width: '100%' }}>
                      <Plus size={12} aria-hidden="true" /> Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Running agent tools &amp; verifying policy constraints...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Footer / Full Studio Shortcut */}
      <div style={{ padding: '12px 14px', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: '8px' }}>
          <label htmlFor={inputId} className="visually-hidden">Message AI Copilot</label>
          <input
            id={inputId}
            type="text"
            className="input-field"
            style={{ minHeight: '38px' }}
            placeholder={agentMode === 'support' ? 'Ask return policy or share order ID...' : 'Ask for products or stock...'}
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            disabled={loading}
          />
          <button type="submit" disabled={loading || !inputMessage.trim()} className="btn btn-coral btn-sm" aria-label="Send message">
            <Send size={15} aria-hidden="true" />
          </button>
        </form>

        {onOpenSupportStudio && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSupportStudio();
            }}
            className="btn btn-ghost btn-sm"
            style={{ fontSize: '0.75rem', justifyContent: 'center' }}
          >
            Open Full Support &amp; Policy Studio →
          </button>
        )}
      </div>
    </dialog>
  );
};

export default AIAssistantModal;
