import React, { useState } from 'react';
import { Plus, Check, ShieldCheck, Ban, Eye, Heart, Scale } from 'lucide-react';
import StarRating from './StarRating';
import { useCart } from '../context/CartContext';
import { useCustomerPrefs } from '../context/CustomerPrefsContext';
import { formatCurrency } from '../utils/currency';

const ProductCard = ({ product, onSelect }) => {
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist, isCompared, toggleCompare } = useCustomerPrefs();
  const [isAdded, setIsAdded] = useState(false);

  const wishlisted = isWishlisted(product);
  const compared = isCompared(product);

  const stock = product.stock !== undefined ? product.stock : 25;
  const isOutOfStock = stock <= 0;
  const isLowStock = stock > 0 && stock <= 5;
  const isFastTrackEligible =
    Number(product.price) > 0 &&
    Number(product.price) < 500 &&
    product.isReturnable !== false &&
    !product.finalSale;

  const isNonReturnable = product.finalSale || product.isReturnable === false;

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addToCart(product, 1);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1400);
  };

  const image =
    product.image ||
    product.imageUrl ||
    product.images?.[0] ||
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';

  const title = product.name || product.title;

  return (
    <article
      className="surface-card card-lift"
      style={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Product Preview Image Button */}
      <button
        type="button"
        onClick={() => onSelect(product)}
        aria-label={`View details for ${title}`}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '4 / 3',
          overflow: 'hidden',
          background: 'var(--bg-tertiary)',
          display: 'block',
          padding: 0,
        }}
      >
        <img
          src={image}
          alt={title}
          loading="lazy"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />

        <div style={{ position: 'absolute', top: '10px', left: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {isOutOfStock ? (
            <span className="badge badge-danger">Out of Stock</span>
          ) : isLowStock ? (
            <span className="badge badge-warning">Only {stock} Left</span>
          ) : (
            <span className="badge badge-success">In Stock</span>
          )}
        </div>

        {product.category && (
          <span
            style={{
              position: 'absolute',
              top: '10px',
              right: '10px',
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '4px 9px',
              borderRadius: 'var(--radius-full)',
              background: 'rgba(9, 10, 14, 0.78)',
              color: '#f5f5f0',
              textTransform: 'capitalize',
            }}
          >
            {product.category}
          </span>
        )}
      </button>

      {/* Body */}
      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {isNonReturnable ? (
            <span className="badge badge-neutral" style={{ fontSize: '0.68rem' }}>
              <Ban size={11} aria-hidden="true" /> Final Sale
            </span>
          ) : isFastTrackEligible ? (
            <span className="badge badge-success" style={{ fontSize: '0.68rem' }}>
              <ShieldCheck size={11} aria-hidden="true" /> Instant Refund &lt;₹500
            </span>
          ) : (
            <span className="badge badge-info" style={{ fontSize: '0.68rem' }}>
              {product.returnWindowDays || 7}-Day Return Policy
            </span>
          )}

          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              type="button"
              aria-pressed={wishlisted}
              aria-label={wishlisted ? `Remove ${title} from wishlist` : `Save ${title} to wishlist`}
              title={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              onClick={() => toggleWishlist(product)}
              className={`btn btn-sm ${wishlisted ? 'btn-coral' : 'btn-ghost'}`}
              style={{ width: '28px', minHeight: '28px', padding: 0 }}
            >
              <Heart size={13} fill={wishlisted ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={compared}
              aria-label={compared ? `Remove ${title} from compare` : `Compare ${title}`}
              title={compared ? 'In comparison tray' : 'Add to compare (max 3)'}
              onClick={() => toggleCompare(product)}
              className={`btn btn-sm ${compared ? 'btn-primary' : 'btn-ghost'}`}
              style={{ width: '28px', minHeight: '28px', padding: 0 }}
            >
              <Scale size={13} aria-hidden="true" />
            </button>
          </div>
        </div>

        <h3 style={{ fontSize: '0.98rem', lineHeight: 1.32, minHeight: '2.6em' }}>
          <button
            type="button"
            onClick={() => onSelect(product)}
            style={{
              textAlign: 'left',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              color: 'var(--text-primary)',
            }}
          >
            {title}
          </button>
        </h3>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <StarRating rating={product.rating || product.averageRating || 4.6} size={14} />
          <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            ({product.reviewsCount || product.numReviews || 14})
          </span>
        </div>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div>
            <div className="mono" style={{ fontSize: '1.16rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {formatCurrency(product.price, product.currency)}
            </div>
            {product.originalPrice && product.originalPrice > product.price && (
              <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textDecoration: 'line-through' }}>
                {formatCurrency(product.originalPrice, product.currency)}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              onClick={() => onSelect(product)}
              className="btn btn-secondary btn-sm"
              aria-label={`Inspect ${title}`}
              title="View product details"
              style={{ width: '34px', padding: 0 }}
            >
              <Eye size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isOutOfStock}
              className={`btn btn-sm ${isAdded ? 'btn-secondary' : 'btn-primary'}`}
              style={{ borderRadius: 'var(--radius-full)' }}
            >
              {isAdded ? (
                <>
                  <Check size={14} color="var(--success)" aria-hidden="true" /> Added
                </>
              ) : (
                <>
                  <Plus size={14} aria-hidden="true" /> Add
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
