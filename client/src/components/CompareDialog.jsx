import React from 'react';
import { X, Scale, ShoppingBag, Sparkles, ShieldCheck, Ban, Trash2 } from 'lucide-react';
import { useCustomerPrefs } from '../context/CustomerPrefsContext';
import { useCart } from '../context/CartContext';
import { useDialogModal } from '../hooks/useDialogModal';
import { formatCurrency } from '../utils/currency';

const CompareDialog = ({ onAskAICompare }) => {
  const { compareItems, isCompareOpen, setIsCompareOpen, removeFromCompare, clearCompare } = useCustomerPrefs();
  const { addToCart } = useCart();
  const dialogRef = useDialogModal(isCompareOpen, () => setIsCompareOpen(false), { lightDismiss: true });

  const handleAICompare = () => {
    const names = compareItems.map((p) => `${p.name || p.title} (${formatCurrency(p.price, p.currency)})`).join(' vs ');
    setIsCompareOpen(false);
    onAskAICompare?.(`Compare value, rating, and refund eligibility between: ${names}`);
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="native-modal native-modal-wide"
      aria-labelledby="compare-dialog-title"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Scale size={20} color="var(--accent-primary)" aria-hidden="true" />
          <h1 id="compare-dialog-title" style={{ fontSize: '1.25rem' }}>
            Side-by-Side Comparison ({compareItems.length}/3)
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setIsCompareOpen(false)}
          className="btn btn-ghost btn-sm"
          aria-label="Close comparison dialog"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {compareItems.length === 0 ? (
        <div className="surface-card" style={{ padding: '28px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          Select 2 or 3 products from the catalog using the Compare icon to compare prices, ratings, stock, and refund policies.
        </div>
      ) : (
        <>
          <div className="table-scroll">
            <table className="data-table">
              <caption className="visually-hidden">Selected Products Comparison Table</caption>
              <thead>
                <tr>
                  <th scope="col">Spec / Rule</th>
                  {compareItems.map((item) => {
                    const id = item._id || item.id;
                    return (
                      <th scope="col" key={id} style={{ minWidth: '180px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
                          <span style={{ textTransform: 'none', color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                            {item.name || item.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFromCompare(id)}
                            aria-label={`Remove ${item.name} from comparison`}
                            style={{ color: 'var(--danger)' }}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Price</th>
                  {compareItems.map((item) => (
                    <td key={item._id || item.id} className="mono" style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                      {formatCurrency(item.price, item.currency)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Category</th>
                  {compareItems.map((item) => (
                    <td key={item._id || item.id}>{item.category || 'General'}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Rating</th>
                  {compareItems.map((item) => (
                    <td key={item._id || item.id} className="mono">
                      ★ {item.rating || item.averageRating || 4.6} ({item.reviewsCount || item.numReviews || 14})
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Availability</th>
                  {compareItems.map((item) => {
                    const stock = item.stock !== undefined ? item.stock : 25;
                    return (
                      <td key={item._id || item.id}>
                        <span className={`badge ${stock <= 0 ? 'badge-danger' : stock <= 5 ? 'badge-warning' : 'badge-success'}`}>
                          {stock <= 0 ? 'Out of Stock' : `${stock} in stock`}
                        </span>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row">Refund Policy</th>
                  {compareItems.map((item) => {
                    const nonRet = item.finalSale || item.isReturnable === false;
                    const fastTrack = !nonRet && Number(item.price) < 500;
                    return (
                      <td key={item._id || item.id}>
                        {nonRet ? (
                          <span className="badge badge-neutral">
                            <Ban size={11} aria-hidden="true" /> Final Sale (POL-RET-004)
                          </span>
                        ) : fastTrack ? (
                          <span className="badge badge-success">
                            <ShieldCheck size={11} aria-hidden="true" /> Auto-Refund &lt;₹500 (7d)
                          </span>
                        ) : (
                          <span className="badge badge-info">
                            {item.returnWindowDays || 7}-Day · HITL ≥ ₹500
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row">Action</th>
                  {compareItems.map((item) => {
                    const out = (item.stock !== undefined ? item.stock : 25) <= 0;
                    return (
                      <td key={item._id || item.id}>
                        <button
                          type="button"
                          disabled={out}
                          onClick={() => addToCart(item, 1)}
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%' }}
                        >
                          <ShoppingBag size={13} aria-hidden="true" /> {out ? 'Unavailable' : 'Add to Bag'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '18px', flexWrap: 'wrap', gap: '10px' }}>
            <button type="button" onClick={clearCompare} className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }}>
              Clear All
            </button>
            {compareItems.length >= 2 && (
              <button type="button" onClick={handleAICompare} className="btn btn-coral btn-sm">
                <Sparkles size={14} aria-hidden="true" /> Ask AI Copilot to Compare
              </button>
            )}
          </div>
        </>
      )}
    </dialog>
  );
};

export default CompareDialog;
