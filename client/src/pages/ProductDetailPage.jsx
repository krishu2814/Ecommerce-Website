import React, { useState, useEffect, useId } from 'react';
import {
  ArrowLeft,
  ShoppingBag,
  Check,
  ShieldCheck,
  Truck,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Trash2,
  Minus,
  Plus,
  Ban,
  Heart,
  Scale,
  BellRing,
  Sparkles,
} from 'lucide-react';
import StarRating from '../components/StarRating';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useCustomerPrefs } from '../context/CustomerPrefsContext';
import api from '../services/api';
import { formatCurrency, formatDate } from '../utils/currency';

const ProductDetailPage = ({ product, onBack, onAskAI }) => {
  const { addToCart } = useCart();
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { addToast } = useToast();
  const {
    isWishlisted,
    toggleWishlist,
    isCompared,
    toggleCompare,
    hasRestockAlert,
    subscribeRestockAlert,
    unsubscribeRestockAlert,
  } = useCustomerPrefs();

  const titleInputId = useId();
  const commentInputId = useId();
  const askInputId = useId();
  const [questionText, setQuestionText] = useState('');

  const [quantity, setQuantity] = useState(1);
  const [liveStock, setLiveStock] = useState(product?.stock !== undefined ? product.stock : 25);
  const [isAdded, setIsAdded] = useState(false);

  const [reviews, setReviews] = useState([]);
  const [newRating, setNewRating] = useState(5);
  const [newTitle, setNewTitle] = useState('');
  const [newComment, setNewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [votedReviews, setVotedReviews] = useState({});

  const productId = product._id || product.id;

  useEffect(() => {
    api
      .get(`/inventory/${productId}`)
      .then((res) => {
        if (res.data?.data?.quantity !== undefined) {
          setLiveStock(res.data.data.quantity);
        }
      })
      .catch(() => {});
  }, [productId]);

  useEffect(() => {
    api
      .get(`/reviews/product/${productId}`)
      .then((res) => {
        if (res.data?.data && Array.isArray(res.data.data)) {
          setReviews(res.data.data);
        }
      })
      .catch(() => {
        setReviews([
          {
            _id: 'rev_demo_1',
            userName: 'Ananya Verma',
            rating: 5,
            title: 'Clean build quality and fast shipping',
            comment: 'Arrived well packed and performs reliably right out of the box.',
            isVerifiedPurchase: true,
            helpfulVotes: { helpful: 6, unhelpful: 0 },
            createdAt: '2026-12-10T10:00:00Z',
          },
        ]);
      });
  }, [productId]);

  const handleAddToCart = () => {
    if (liveStock <= 0) return;
    addToCart(product, quantity);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1400);
  };

  const handleVote = async (reviewId, voteType) => {
    const keyLower = String(voteType).toLowerCase();
    const apiVoteType = keyLower === 'unhelpful' ? 'UNHELPFUL' : 'HELPFUL';

    if (votedReviews[reviewId]) {
      addToast('You have already voted on this review.', 'info');
      return;
    }

    try {
      await api.post(`/reviews/${reviewId}/vote`, { voteType: apiVoteType });
      setVotedReviews((prev) => ({ ...prev, [reviewId]: keyLower }));
      setReviews((prev) =>
        prev.map((r) => {
          if (r._id === reviewId) {
            const currentVotes = r.helpfulVotes || { helpful: 0, unhelpful: 0 };
            return {
              ...r,
              helpfulVotes: {
                ...currentVotes,
                [keyLower]: (currentVotes[keyLower] || 0) + 1,
              },
            };
          }
          return r;
        })
      );
      addToast('Feedback recorded.', 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Sign in to vote on product reviews.', 'error');
    }
  };

  const handleDeleteReview = async (reviewId) => {
    try {
      await api.delete(`/reviews/${reviewId}`);
      setReviews((prev) => prev.filter((r) => r._id !== reviewId));
      addToast('Review deleted.', 'info');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Unable to delete review.', 'error');
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    if (!newComment.trim()) {
      addToast('Please write a review comment.', 'warning');
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await api.post('/reviews', {
        productId,
        rating: newRating,
        title: newTitle.trim() || 'Customer Review',
        comment: newComment.trim(),
      });
      const created = res.data?.data || {
        _id: `rev-${Date.now()}`,
        userName: user.name || user.email,
        userId: user.id || user.userId || user._id,
        rating: newRating,
        title: newTitle.trim() || 'Customer Review',
        comment: newComment.trim(),
        isVerifiedPurchase: false,
        helpfulVotes: { helpful: 0, unhelpful: 0 },
        createdAt: new Date().toISOString(),
      };
      setReviews((prev) => [created, ...prev]);
      setNewTitle('');
      setNewComment('');
      addToast('Review submitted!', 'success');
    } catch (error) {
      addToast(error?.response?.data?.message || 'Failed to submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const isOutOfStock = liveStock <= 0;
  const isLowStock = liveStock > 0 && liveStock <= 5;
  const isNonReturnable = product.finalSale || product.isReturnable === false;
  const isFastTrack = !isNonReturnable && Number(product.price) < 500;
  const wishlisted = isWishlisted(product);
  const compared = isCompared(product);
  const restockSubscribed = hasRestockAlert(productId);
  const currentUserId = user?.id || user?.userId || user?._id;
  const image =
    product.image ||
    product.imageUrl ||
    product.images?.[0] ||
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div>
        <button type="button" onClick={onBack} className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} aria-hidden="true" /> Back to Catalog
        </button>
      </div>

      <section className="product-detail-grid">
        <div
          className="surface-card"
          style={{ overflow: 'hidden', position: 'relative', minHeight: '360px', maxHeight: '480px', background: 'var(--bg-tertiary)' }}
        >
          <img
            src={image}
            alt={product.name || product.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          <div style={{ position: 'absolute', top: '16px', left: '16px' }}>
            {isOutOfStock ? (
              <span className="badge badge-danger">Out of Stock</span>
            ) : isLowStock ? (
              <span className="badge badge-warning">Low Stock · {liveStock} Left</span>
            ) : (
              <span className="badge badge-success">Live Stock · {liveStock} Units</span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-primary)', textTransform: 'uppercase' }}>
              {product.category || 'Catalog'} · ID {String(productId).slice(-8)}
            </span>
            <h1 style={{ fontSize: 'clamp(1.5rem, 3vw, 2.1rem)', marginTop: '6px' }}>
              {product.name || product.title}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <StarRating rating={product.rating || 4.7} size={17} />
            <span className="mono" style={{ fontSize: '0.88rem', fontWeight: 700 }}>{product.rating || 4.7} / 5.0</span>
            <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>({reviews.length} reviews)</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
            <span className="mono" style={{ fontSize: '2.1rem', fontWeight: 700 }}>
              {formatCurrency(product.price, product.currency)}
            </span>
            {product.originalPrice && product.originalPrice > product.price && (
              <span className="mono" style={{ fontSize: '1.05rem', color: 'var(--text-muted)', textDecoration: 'line-through' }}>
                {formatCurrency(product.originalPrice, product.currency)}
              </span>
            )}
          </div>

          <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: 1.65 }}>
            {product.description}
          </p>

          {/* Return Policy Metadata Card */}
          <div className="surface-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.88rem' }}>
              {isNonReturnable ? (
                <>
                  <Ban size={16} color="var(--danger)" aria-hidden="true" />
                  <span>Final Sale / Non-Returnable Item (POL-RET-004)</span>
                </>
              ) : isFastTrack ? (
                <>
                  <ShieldCheck size={16} color="var(--success)" aria-hidden="true" />
                  <span>Instant Refund Eligible (&lt; ₹500 · {product.returnWindowDays || 7}-Day Window · POL-RET-001)</span>
                </>
              ) : (
                <>
                  <RotateCcw size={16} color="var(--info)" aria-hidden="true" />
                  <span>{product.returnWindowDays || 7}-Day Return Policy · Escalates to Human Review ≥ ₹500 (POL-RET-002)</span>
                </>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              <Truck size={15} color="var(--accent-primary)" aria-hidden="true" />
              <span>Dual-phase inventory reservation prevents overselling during checkout.</span>
            </div>
          </div>

          {/* Quantity, Add, Wishlist, Compare & Restock Alert */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', paddingTop: '6px' }}>
            {!isOutOfStock && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-medium)',
                  borderRadius: 'var(--radius-md)',
                  padding: '4px 8px',
                }}
              >
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="btn btn-ghost btn-sm"
                  style={{ width: '32px', padding: 0 }}
                >
                  <Minus size={14} aria-hidden="true" />
                </button>
                <span className="mono" style={{ minWidth: '24px', textAlign: 'center', fontWeight: 700 }}>{quantity}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, liveStock), q + 1))}
                  className="btn btn-ghost btn-sm"
                  style={{ width: '32px', padding: 0 }}
                >
                  <Plus size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            {isOutOfStock ? (
              <button
                type="button"
                aria-pressed={restockSubscribed}
                onClick={() =>
                  restockSubscribed ? unsubscribeRestockAlert(product) : subscribeRestockAlert(product)
                }
                className={`btn btn-lg ${restockSubscribed ? 'btn-secondary' : 'btn-coral'}`}
                style={{ flex: 1, minWidth: '220px' }}
              >
                <BellRing size={17} aria-hidden="true" />
                {restockSubscribed ? 'Restock Alert Active (Unsubscribe)' : 'Notify Me When Back in Stock'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAddToCart}
                className={`btn btn-lg ${isAdded ? 'btn-secondary' : 'btn-primary'}`}
                style={{ flex: 1, minWidth: '200px' }}
              >
                {isAdded ? (
                  <>
                    <Check size={18} color="var(--success)" aria-hidden="true" /> Added to Cart
                  </>
                ) : (
                  <>
                    <ShoppingBag size={18} aria-hidden="true" /> Add to Cart
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              aria-pressed={wishlisted}
              onClick={() => toggleWishlist(product)}
              className={`btn btn-lg ${wishlisted ? 'btn-coral' : 'btn-secondary'}`}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              title={wishlisted ? 'Saved in wishlist' : 'Save to wishlist'}
            >
              <Heart size={17} fill={wishlisted ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>

            <button
              type="button"
              aria-pressed={compared}
              onClick={() => toggleCompare(product)}
              className={`btn btn-lg ${compared ? 'btn-primary' : 'btn-secondary'}`}
              aria-label={compared ? 'Remove from comparison' : 'Compare product'}
              title={compared ? 'Added to compare tray' : 'Compare'}
            >
              <Scale size={17} aria-hidden="true" />
            </button>
          </div>

          {/* Inline Product AI Q&A Assistant Bar */}
          {onAskAI && (
            <div className="surface-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700 }}>
                <Sparkles size={15} color="var(--accent-coral)" aria-hidden="true" />
                <span>Ask AI About This Item</span>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() =>
                    onAskAI(
                      `What is the return & refund policy for "${product.name || product.title}" priced at ${formatCurrency(product.price, product.currency)} (${isNonReturnable ? 'finalSale' : `${product.returnWindowDays || 7} days`})?`,
                      'support'
                    )
                  }
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.74rem', borderRadius: 'var(--radius-full)' }}
                >
                  Check return &amp; refund policy
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskAI(
                      `Recommend similar ${product.category || ''} alternatives near ${formatCurrency(product.price, product.currency)}`,
                      'shopping'
                    )
                  }
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.74rem', borderRadius: 'var(--radius-full)' }}
                >
                  Compare alternatives
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!questionText.trim()) return;
                  onAskAI(`Regarding "${product.name || product.title}": ${questionText.trim()}`, 'shopping');
                  setQuestionText('');
                }}
                style={{ display: 'flex', gap: '8px' }}
              >
                <label htmlFor={askInputId} className="visually-hidden">Ask a question about this product</label>
                <input
                  id={askInputId}
                  type="text"
                  placeholder="Ask about compatibility, durability, or shipping..."
                  className="input-field"
                  style={{ minHeight: '36px', fontSize: '0.82rem' }}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                />
                <button type="submit" className="btn btn-coral btn-sm" disabled={!questionText.trim()}>
                  Ask AI
                </button>
              </form>
            </div>
          )}
        </div>
      </section>

      {/* Reviews Section */}
      <section className="surface-card" style={{ padding: '26px', display: 'flex', flexDirection: 'column', gap: '22px' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MessageSquare size={18} color="var(--accent-primary)" aria-hidden="true" /> Verified Customer Reviews
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Served by Review-Service with verified purchase flags and helpfulness voting.
          </p>
        </div>

        <form onSubmit={handleReviewSubmit} style={{ display: 'grid', gap: '12px', padding: '16px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>Leave a review</span>
            <div style={{ display: 'flex', gap: '4px' }} role="group" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setNewRating(star)}
                  className={`btn btn-sm ${newRating >= star ? 'btn-coral' : 'btn-secondary'}`}
                  aria-label={`${star} star${star > 1 ? 's' : ''}`}
                  style={{ minWidth: '34px', padding: '4px 8px' }}
                >
                  {star}★
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor={titleInputId} className="field-label">Headline</label>
            <input
              id={titleInputId}
              type="text"
              placeholder="Summarize your experience"
              className="input-field"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label htmlFor={commentInputId} className="field-label">Review details</label>
            <textarea
              id={commentInputId}
              rows={2}
              required
              placeholder="Share build quality, delivery condition, or sizing feedback..."
              className="input-field"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
          </div>

          <div>
            <button type="submit" disabled={submittingReview} className="btn btn-primary btn-sm">
              {submittingReview ? 'Submitting...' : 'Post Review'}
            </button>
          </div>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {reviews.map((rev) => {
            const isOwner = currentUserId && String(rev.userId) === String(currentUserId);
            return (
              <article
                key={rev._id}
                style={{
                  padding: '16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <StarRating rating={rev.rating} size={14} />
                    <strong>{rev.title}</strong>
                    {rev.isVerifiedPurchase && (
                      <span className="badge badge-success" style={{ fontSize: '0.68rem' }}>
                        Verified Purchase
                      </span>
                    )}
                  </div>
                  <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {rev.userName || 'Customer'} · {formatDate(rev.createdAt)}
                  </span>
                </div>

                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{rev.comment}</p>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={() => handleVote(rev._id, 'helpful')} className="btn btn-ghost btn-sm">
                      <ThumbsUp size={13} aria-hidden="true" /> Helpful ({rev.helpfulVotes?.helpful || 0})
                    </button>
                    <button type="button" onClick={() => handleVote(rev._id, 'unhelpful')} className="btn btn-ghost btn-sm">
                      <ThumbsDown size={13} aria-hidden="true" /> ({rev.helpfulVotes?.unhelpful || 0})
                    </button>
                  </div>
                  {(isOwner || user?.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(rev._id)}
                      className="btn btn-danger btn-sm"
                    >
                      <Trash2 size={13} aria-hidden="true" /> Delete
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default ProductDetailPage;
