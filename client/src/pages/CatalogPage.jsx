import React, { useState, useEffect, useId } from 'react';
import {
  Sparkles,
  SlidersHorizontal,
  ArrowUpDown,
  Check,
  RefreshCw,
  ShieldCheck,
  Zap,
  ArrowRight,
  Database,
  Scale,
  Heart,
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import api from '../services/api';
import { useCustomerPrefs } from '../context/CustomerPrefsContext';
import { formatCurrency } from '../utils/currency';

const DEFAULT_PRODUCTS = [
  {
    _id: 'prod_fast_1',
    name: 'Anodized Aluminum MagSafe Desk Dock & Cable Organizer',
    description: 'Precision CNC-machined weighted aluminum phone dock built for dual workstations. Eligible for 7-day fast-track autonomous refund (< ₹500).',
    price: 449,
    originalPrice: 699,
    category: 'Accessories',
    stock: 22,
    rating: 4.8,
    reviewsCount: 54,
    isReturnable: true,
    returnWindowDays: 7,
    image: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?auto=format&fit=crop&w=700&q=80',
  },
  {
    _id: 'prod_fast_2',
    name: 'Braided 100W USB-C Kevlar Fast-Charge Cable (2m)',
    description: 'High-flexibility nylon braided PD cable with E-marker chip and anodized connectors. Instant auto-refund eligible under ₹500.',
    price: 349,
    originalPrice: 499,
    category: 'Accessories',
    stock: 46,
    rating: 4.9,
    reviewsCount: 118,
    isReturnable: true,
    returnWindowDays: 7,
    image: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=700&q=80',
  },
  {
    _id: 'prod_1',
    name: 'Sony WH-1000XM5 Wireless Noise-Cancelling Headphones',
    description: 'Flagship multi-microphone ANC headphones with 30-hour battery life and studio acoustic tuning.',
    price: 24999,
    originalPrice: 29990,
    category: 'Electronics',
    stock: 18,
    rating: 4.9,
    reviewsCount: 48,
    isReturnable: true,
    returnWindowDays: 7,
    image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=700&q=80',
  },
  {
    _id: 'prod_2',
    name: 'Titanium Smart Chronograph Watch Ultra Series',
    description: 'Aerospace titanium case with sapphire crystal, dual-frequency GPS, and 36-hour battery endurance.',
    price: 18499,
    originalPrice: 21999,
    category: 'Electronics',
    stock: 9,
    rating: 4.8,
    reviewsCount: 34,
    isReturnable: true,
    returnWindowDays: 7,
    image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=700&q=80',
  },
  {
    _id: 'prod_3',
    name: 'Nike Air Zoom Pegasus 40 Road Runners',
    description: 'Responsive React foam midsole paired with dual Air Zoom units for daily distance tempo training.',
    price: 8995,
    originalPrice: 11495,
    category: 'Footwear',
    stock: 24,
    rating: 4.7,
    reviewsCount: 89,
    isReturnable: true,
    returnWindowDays: 7,
    image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=700&q=80',
  },
  {
    _id: 'prod_5',
    name: 'Keychron Q1 Pro CNC Aluminum Mechanical Keyboard',
    description: 'Hot-swappable QMK/VIA wireless mechanical keyboard featuring double-gasket acoustic dampening.',
    price: 14999,
    originalPrice: 16999,
    category: 'Accessories',
    stock: 4,
    rating: 4.9,
    reviewsCount: 65,
    isReturnable: true,
    returnWindowDays: 7,
    image: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=700&q=80',
  },
  {
    _id: 'prod_6',
    name: 'Minimalist Matte Ceramic Espresso Pouring Mug',
    description: 'Heavy-walled architectural ceramic mug retaining thermal warmth cleanly during deep focus sprints.',
    price: 475,
    originalPrice: 650,
    category: 'Home',
    stock: 15,
    rating: 4.7,
    reviewsCount: 39,
    isReturnable: true,
    returnWindowDays: 7,
    image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=700&q=80',
  },
  {
    _id: 'prod_7',
    name: 'Everyday Weatherproof Commuter Backpack 20L',
    description: 'Recycled ballistic canvas commuter carry with modular origami laptop dividers.',
    price: 6499,
    originalPrice: 7999,
    category: 'Fashion',
    stock: 0,
    rating: 4.8,
    reviewsCount: 42,
    isReturnable: true,
    returnWindowDays: 7,
    image: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=700&q=80',
  },
];

const CATEGORIES = ['All', 'Electronics', 'Footwear', 'Accessories', 'Fashion', 'Home'];

const CatalogPage = ({ onSelectProduct, searchQuery, onOpenAI, onNavigate }) => {
  const maxPriceId = useId();
  const sortSelectId = useId();
  const inStockId = useId();
  const fastTrackId = useId();
  const wishlistFilterId = useId();

  const { isWishlisted, wishlistIds, compareItems, setIsCompareOpen, clearCompare } = useCustomerPrefs();

  const [products, setProducts] = useState(DEFAULT_PRODUCTS);
  const [dataSource, setDataSource] = useState('preview'); // 'live-db' | 'preview'
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [maxPrice, setMaxPrice] = useState(30000);
  const [minRating, setMinRating] = useState(0);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyFastTrack, setOnlyFastTrack] = useState(false);
  const [onlyWishlisted, setOnlyWishlisted] = useState(false);
  const [sortBy, setSortBy] = useState('recommended');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        const res = await api.get('/products');
        if (res.data?.data && Array.isArray(res.data.data) && res.data.data.length > 0) {
          setProducts(res.data.data);
          setDataSource('live-db');
          return;
        }
      } catch (err) {
        // Fall through to demo stream cleanly
      }

      try {
        const response = await fetch('https://dummyjson.com/products?limit=24');
        const data = await response.json();
        if (data && Array.isArray(data.products) && data.products.length > 0) {
          const mapped = data.products.map((p) => {
            let cat = 'Accessories';
            const rawCat = (p.category || '').toLowerCase();
            if (rawCat.includes('smart') || rawCat.includes('laptop') || rawCat.includes('tablet')) {
              cat = 'Electronics';
            } else if (rawCat.includes('shoe')) {
              cat = 'Footwear';
            } else if (rawCat.includes('dress') || rawCat.includes('shirt') || rawCat.includes('bag')) {
              cat = 'Fashion';
            } else if (rawCat.includes('home') || rawCat.includes('furniture') || rawCat.includes('kitchen')) {
              cat = 'Home';
            }

            const inrPrice = Math.max(249, Math.round(Number(p.price || 10) * 85));
            const isNonReturnable = rawCat.includes('beauty') || rawCat.includes('fragrance') || rawCat.includes('grocer');

            return {
              _id: `dj_${p.id}`,
              name: p.title,
              description: p.description,
              price: inrPrice,
              originalPrice: Math.round(inrPrice * (1 + (p.discountPercentage || 14) / 100)),
              category: cat,
              stock: p.stock || 20,
              rating: Number(p.rating?.toFixed(1) || 4.5),
              reviewsCount: (p.reviews && p.reviews.length * 10) || 18,
              isReturnable: !isNonReturnable,
              finalSale: isNonReturnable,
              returnWindowDays: isNonReturnable ? 0 : 7,
              image: p.thumbnail || p.images?.[0],
            };
          });

          setProducts([...DEFAULT_PRODUCTS, ...mapped]);
        }
      } catch (err) {
        // Keep DEFAULT_PRODUCTS
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, []);

  const filteredProducts = products
    .filter((p) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchName = (p.name || p.title || '').toLowerCase().includes(q);
        const matchDesc = (p.description || '').toLowerCase().includes(q);
        const matchCat = (p.category || '').toLowerCase().includes(q);
        if (!matchName && !matchDesc && !matchCat) return false;
      }

      if (selectedCategory !== 'All' && (p.category || '').toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }

      if (Number(p.price) > maxPrice) return false;

      if ((p.rating || p.averageRating || 0) < minRating) return false;

      if (onlyInStock && (p.stock !== undefined ? p.stock : 10) <= 0) return false;

      if (onlyFastTrack && (Number(p.price) >= 500 || p.isReturnable === false || p.finalSale)) {
        return false;
      }

      if (onlyWishlisted && !isWishlisted(p._id || p.id)) {
        return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'price-low') return a.price - b.price;
      if (sortBy === 'price-high') return b.price - a.price;
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      return 0;
    });

  const resetFilters = () => {
    setSelectedCategory('All');
    setMaxPrice(30000);
    setMinRating(0);
    setOnlyInStock(false);
    setOnlyFastTrack(false);
    setOnlyWishlisted(false);
    setSortBy('recommended');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Editorial Bento Hero */}
      <section className="bento-hero">
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '20px' }}>
          <div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
              <span className="badge badge-success">
                <Zap size={12} aria-hidden="true" /> Event-Driven Saga
              </span>
              <span className="badge badge-info">
                <ShieldCheck size={12} aria-hidden="true" /> Policy-Grounded AI
              </span>
            </div>

            <h1 style={{ fontSize: 'clamp(1.9rem, 4vw, 2.95rem)', letterSpacing: '-0.035em', lineHeight: 1.08 }}>
              Smart Storefront. <br />
              <span className="gradient-text">Deterministic Guardrails.</span>
            </h1>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.98rem', lineHeight: 1.65, maxWidth: '58ch', marginTop: '14px' }}>
              Explore hardware, gear &amp; accessories across 11 distributed microservices—backed by real-time inventory locking, RabbitMQ event choreography, and our Policy-Grounded Support Agent.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => document.getElementById('catalog-grid')?.scrollIntoView({ behavior: 'smooth' })}
              className="btn btn-primary btn-lg"
            >
              Browse Catalog
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('support-studio')}
              className="btn btn-coral btn-lg"
            >
              <ShieldCheck size={18} aria-hidden="true" /> Support &amp; Policy Studio
            </button>
            <button type="button" onClick={onOpenAI} className="btn btn-secondary btn-lg">
              <Sparkles size={17} color="var(--accent-primary)" aria-hidden="true" /> Ask AI Copilot
            </button>
          </div>
        </div>

        {/* Right Bento Telemetry / Feature Tiles */}
        <div style={{ position: 'relative', zIndex: 1, display: 'grid', gap: '12px', alignContent: 'space-between' }}>
          <div className="surface-card" style={{ padding: '16px 18px', borderColor: 'var(--border-medium)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <span className="badge badge-success mono">POL-RET-001</span>
              <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                Autonomous SLA
              </span>
            </div>
            <h2 style={{ fontSize: '0.98rem', marginBottom: '4px' }}>Instant Fast-Track Refunds &lt; ₹500</h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Prepaid orders under ₹500 within 7 days of delivery pass deterministic verification automatically; higher amounts escalate to Human-in-the-Loop review.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <button
              type="button"
              onClick={() => {
                setOnlyFastTrack(true);
                document.getElementById('catalog-grid')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="surface-card card-lift"
              style={{ padding: '14px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '6px' }}
            >
              <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                QUICK FILTER
              </span>
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>Items Under ₹500</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                Test instant refund flow <ArrowRight size={12} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate?.('support-studio')}
              className="surface-card card-lift"
              style={{ padding: '14px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '6px' }}
            >
              <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent-coral)', fontWeight: 700 }}>
                HYBRID RAG
              </span>
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>Policy Rulebook</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                Search 9 cited rules <ArrowRight size={12} aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Category Pills + Catalog Data Source Indicator */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto', paddingBottom: '2px' }}>
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                style={{ borderRadius: 'var(--radius-full)' }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <span className="badge badge-neutral mono" style={{ textTransform: 'none' }}>
          <Database size={12} aria-hidden="true" />
          {dataSource === 'live-db' ? 'Live Product-Service DB' : 'Storefront Demo Stream (Add DB items via Admin Ops)'}
        </span>
      </div>

      {/* Main Catalog Grid */}
      <div id="catalog-grid" className="catalog-layout">
        {/* Sidebar Filters */}
        <aside className="surface-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
            <h2 style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <SlidersHorizontal size={16} aria-hidden="true" /> Refine Catalog
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-primary)' }}
            >
              Reset
            </button>
          </div>

          <div className="field-group">
            <label htmlFor={maxPriceId} className="field-label">
              Max Price: <span className="mono" style={{ color: 'var(--text-primary)' }}>{formatCurrency(maxPrice)}</span>
            </label>
            <input
              id={maxPriceId}
              type="range"
              min="250"
              max="30000"
              step="250"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              style={{ width: '100%' }}
            />
            <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              <span>₹250</span>
              <span>₹30,000</span>
            </div>
          </div>

          <fieldset style={{ border: 'none', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <legend className="field-label" style={{ marginBottom: '4px' }}>
              Minimum Rating
            </legend>
            {[
              { label: 'All Ratings', value: 0 },
              { label: '4.5★ & Above', value: 4.5 },
              { label: '4.0★ & Above', value: 4.0 },
            ].map((r) => (
              <button
                key={r.value}
                type="button"
                aria-pressed={minRating === r.value}
                onClick={() => setMinRating(r.value)}
                className={`btn btn-sm ${minRating === r.value ? 'btn-primary' : 'btn-ghost'}`}
                style={{ justifyContent: 'space-between', width: '100%' }}
              >
                <span>{r.label}</span>
                {minRating === r.value && <Check size={14} aria-hidden="true" />}
              </button>
            ))}
          </fieldset>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
            <label htmlFor={inStockId} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                id={inStockId}
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
                style={{ width: '16px', height: '16px' }}
              />
              <span>In-stock items only</span>
            </label>

            <label htmlFor={fastTrackId} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                id={fastTrackId}
                type="checkbox"
                checked={onlyFastTrack}
                onChange={(e) => setOnlyFastTrack(e.target.checked)}
                style={{ width: '16px', height: '16px' }}
              />
              <span>Fast-Track Refund (&lt; ₹500)</span>
            </label>

            <label htmlFor={wishlistFilterId} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                id={wishlistFilterId}
                type="checkbox"
                checked={onlyWishlisted}
                onChange={(e) => setOnlyWishlisted(e.target.checked)}
                style={{ width: '16px', height: '16px' }}
              />
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Heart size={13} color="var(--accent-coral)" aria-hidden="true" />
                Saved Wishlist ({wishlistIds.length})
              </span>
            </label>
          </div>
        </aside>

        {/* Product List */}
        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
            <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              {loading ? 'Refreshing catalog...' : (
                <>
                  Showing <strong className="mono" style={{ color: 'var(--text-primary)' }}>{filteredProducts.length}</strong> products
                  {searchQuery && ` matching "${searchQuery}"`}
                </>
              )}
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ArrowUpDown size={15} color="var(--text-muted)" aria-hidden="true" />
              <label htmlFor={sortSelectId} className="visually-hidden">
                Sort products
              </label>
              <select
                id={sortSelectId}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="input-field"
                style={{ width: 'auto', minHeight: '36px', padding: '4px 12px', fontSize: '0.84rem' }}
              >
                <option value="recommended">Featured</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
              </select>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="surface-card" style={{ padding: '56px 20px', textAlign: 'center' }}>
              <h2 style={{ fontSize: '1.15rem', marginBottom: '8px' }}>No matching products</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '18px' }}>
                Adjust your price cap, category, or search term to view products.
              </p>
              <button type="button" onClick={resetFilters} className="btn btn-secondary btn-sm">
                <RefreshCw size={14} aria-hidden="true" /> Clear All Filters
              </button>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(255px, 1fr))',
                gap: '20px',
              }}
            >
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product._id || product.id}
                  product={product}
                  onSelect={onSelectProduct}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Floating Compare Tray */}
      {compareItems.length > 0 && (
        <div
          className="surface-elevated animate-enter"
          style={{
            position: 'sticky',
            bottom: '18px',
            zIndex: 700,
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Scale size={18} color="var(--accent-primary)" aria-hidden="true" />
            <strong style={{ fontSize: '0.9rem' }}>Compare Tray ({compareItems.length}/3):</strong>
            {compareItems.map((item) => (
              <span key={item._id || item.id} className="badge badge-neutral">
                {item.name || item.title}
              </span>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={clearCompare} className="btn btn-ghost btn-sm">
              Clear
            </button>
            <button type="button" onClick={() => setIsCompareOpen(true)} className="btn btn-primary btn-sm">
              Compare Side-by-Side
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CatalogPage;
