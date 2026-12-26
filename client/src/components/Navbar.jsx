import React, { useState, useId } from 'react';
import {
  ShoppingBag,
  Search,
  Sun,
  Moon,
  Sparkles,
  User as UserIcon,
  LogOut,
  Package,
  RotateCcw,
  LayoutDashboard,
  ShieldCheck,
  Bell,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useTheme } from '../context/ThemeContext';
import NotificationsDialog from './NotificationsDialog';

const Navbar = ({ currentPage, onNavigate, onSearch, searchQuery, onOpenAI }) => {
  const { user, isAuthenticated, openAuthModal, logout } = useAuth();
  const { totalCount, setIsDrawerOpen } = useCart();
  const { theme, toggleTheme } = useTheme();

  const searchId = useId();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifCount, setNotifCount] = useState(0);

  const navItems = [
    { id: 'catalog', label: 'Shop', protected: false },
    { id: 'support-studio', label: 'Help & Returns Policy', protected: false, highlight: true },
    { id: 'orders', label: 'My Orders', protected: true },
    { id: 'returns', label: 'Returns', protected: true },
  ];

  const isOpsUser = isAuthenticated && (user?.role === 'admin' || user?.role === 'vendor');
  if (isOpsUser) {
    navItems.push({ id: 'dashboard', label: 'Seller Desk', protected: true });
  }

  const handleNavClick = (item) => {
    setIsMobileNavOpen(false);
    if (item.protected && !isAuthenticated) {
      openAuthModal('signin');
      return;
    }
    onNavigate(item.id);
  };

  return (
    <>
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 800,
          background: 'var(--bg-glass)',
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div
          style={{
            maxWidth: '1340px',
            margin: '0 auto',
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
          }}
        >
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              textAlign: 'left',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <ShoppingBag size={19} aria-hidden="true" />
            </div>
            <div>
              <span style={{ display: 'block', fontFamily: 'var(--font-heading)', fontSize: '1.15rem', fontWeight: 700, lineHeight: 1.05 }}>
                Nex<span className="coral-text">Store</span>
              </span>
              <span className="mono" style={{ fontSize: '0.64rem', color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Curated Storefront
              </span>
            </div>
          </button>

          {/* Primary Navigation */}
          <nav aria-label="Primary" className="nav-desktop-links">
            {navItems.map((item) => {
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  aria-current={active ? 'page' : undefined}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 12px',
                    borderRadius: 'var(--radius-full)',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    background: active
                      ? 'var(--accent-primary)'
                      : item.highlight
                        ? 'var(--bg-tertiary)'
                        : 'transparent',
                    color: active ? 'var(--accent-primary-ink)' : 'var(--text-secondary)',
                    border: item.highlight && !active ? '1px solid var(--border-medium)' : '1px solid transparent',
                    transition: 'all var(--transition-fast)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.highlight && <ShieldCheck size={14} aria-hidden="true" />}
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Search */}
          <search style={{ flex: 1, maxWidth: '300px', minWidth: '150px' }}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (currentPage !== 'catalog') onNavigate('catalog');
              }}
              style={{ position: 'relative' }}
            >
              <label htmlFor={searchId} className="visually-hidden">
                Search products
              </label>
              <Search
                size={16}
                aria-hidden="true"
                style={{ position: 'absolute', left: '12px', top: '11px', color: 'var(--text-muted)' }}
              />
              <input
                id={searchId}
                type="search"
                placeholder="Search products..."
                className="input-field"
                spellCheck={false}
                autoCapitalize="none"
                style={{ paddingLeft: '36px', minHeight: '38px', fontSize: '0.84rem', borderRadius: 'var(--radius-full)' }}
                value={searchQuery}
                onChange={(e) => {
                  onSearch(e.target.value);
                  if (currentPage !== 'catalog') onNavigate('catalog');
                }}
              />
            </form>
          </search>

          {/* Utility Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={onOpenAI}
              className="btn btn-coral btn-sm"
              style={{ borderRadius: 'var(--radius-full)', paddingInline: '12px' }}
              title="Open AI Shopping & Support Assistant"
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>AI Assistant</span>
            </button>

            <button
              type="button"
              onClick={() => setIsNotifOpen(true)}
              className="btn btn-secondary btn-sm"
              style={{ position: 'relative', width: '36px', padding: 0 }}
              aria-label={`Event notifications${notifCount > 0 ? ` (${notifCount})` : ''}`}
              title="Event Notifications"
            >
              <Bell size={16} aria-hidden="true" />
              {notifCount > 0 && (
                <span
                  className="mono"
                  style={{
                    position: 'absolute',
                    top: '-5px',
                    right: '-5px',
                    minWidth: '17px',
                    height: '17px',
                    padding: '0 4px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--accent-coral)',
                    color: 'var(--accent-coral-ink)',
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {notifCount > 99 ? '99+' : notifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="btn btn-secondary btn-sm"
              style={{ width: '36px', padding: 0 }}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="btn btn-secondary btn-sm"
              style={{ position: 'relative', width: '36px', padding: 0 }}
              aria-label={`Open cart (${totalCount} items)`}
              title="Open shopping cart"
            >
              <ShoppingBag size={16} aria-hidden="true" />
              {totalCount > 0 && (
                <span
                  className="mono"
                  style={{
                    position: 'absolute',
                    top: '-5px',
                    right: '-5px',
                    minWidth: '17px',
                    height: '17px',
                    padding: '0 4px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {totalCount}
                </span>
              )}
            </button>

            {/* User Account */}
            <div style={{ position: 'relative' }}>
              {isAuthenticated ? (
                <>
                  <button
                    type="button"
                    aria-expanded={isUserMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setIsUserMenuOpen((prev) => !prev)}
                    className="btn btn-secondary btn-sm"
                    style={{ gap: '8px', paddingInline: '10px' }}
                  >
                    <span
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: 'var(--radius-full)',
                        background: 'var(--accent-primary)',
                        color: 'var(--accent-primary-ink)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                    </span>
                    <span style={{ maxWidth: '88px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {user.name || user.email.split('@')[0]}
                    </span>
                  </button>

                  {isUserMenuOpen && (
                    <div
                      role="menu"
                      className="surface-elevated animate-enter"
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 'calc(100% + 8px)',
                        width: '225px',
                        padding: '8px',
                        zIndex: 950,
                      }}
                    >
                      <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border-subtle)', marginBottom: '6px' }}>
                        <div style={{ fontSize: '0.86rem', fontWeight: 700 }}>{user.name || 'Customer'}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', wordBreak: 'break-all' }}>{user.email}</div>
                        <span className="badge badge-info" style={{ marginTop: '6px' }}>
                          {user.role || 'customer'}
                        </span>
                      </div>

                      {[
                        { id: 'support-studio', label: 'Help & Policy Center', icon: ShieldCheck },
                        { id: 'orders', label: 'My Orders', icon: Package },
                        { id: 'returns', label: 'Returns & Refunds', icon: RotateCcw },
                        ...(isOpsUser ? [{ id: 'dashboard', label: 'Seller Operations', icon: LayoutDashboard }] : []),
                      ].map((entry) => {
                        const Icon = entry.icon;
                        return (
                          <button
                            key={entry.id}
                            role="menuitem"
                            type="button"
                            onClick={() => {
                              onNavigate(entry.id);
                              setIsUserMenuOpen(false);
                            }}
                            className="btn btn-ghost btn-sm"
                            style={{ width: '100%', justifyContent: 'flex-start', marginBottom: '2px' }}
                          >
                            <Icon size={15} aria-hidden="true" /> {entry.label}
                          </button>
                        );
                      })}

                      <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: '6px', paddingTop: '6px' }}>
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            logout();
                            setIsUserMenuOpen(false);
                          }}
                          className="btn btn-danger btn-sm"
                          style={{ width: '100%', justifyContent: 'flex-start' }}
                        >
                          <LogOut size={15} aria-hidden="true" /> Sign Out
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className="btn btn-primary btn-sm"
                >
                  <UserIcon size={15} aria-hidden="true" />
                  <span>Sign In</span>
                </button>
              )}
            </div>

            {/* Mobile Nav Button */}
            <button
              type="button"
              className="btn btn-secondary btn-sm nav-mobile-toggle"
              style={{ width: '36px', padding: 0 }}
              aria-expanded={isMobileNavOpen}
              aria-label="Toggle navigation menu"
              onClick={() => setIsMobileNavOpen((prev) => !prev)}
            >
              {isMobileNavOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Tray */}
        {isMobileNavOpen && (
          <nav
            aria-label="Mobile"
            style={{
              padding: '10px 20px 16px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`btn btn-sm ${currentPage === item.id ? 'btn-primary' : 'btn-secondary'}`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <NotificationsDialog
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        onCountUpdate={setNotifCount}
      />
    </>
  );
};

export default Navbar;
