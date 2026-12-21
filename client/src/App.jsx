import React, { useState, useEffect } from 'react';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';

import Navbar from './components/Navbar';
import Footer from './components/Footer';
import CartDrawer from './components/CartDrawer';
import Toast from './components/Toast';
import AuthModal from './components/AuthModal';
import AIAssistantModal from './components/AIAssistantModal';

import CatalogPage from './pages/CatalogPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CheckoutPage from './pages/CheckoutPage';
import OrdersPage from './pages/OrdersPage';
import ReturnsPortalPage from './pages/ReturnsPortalPage';
import DashboardPage from './pages/DashboardPage';
import SupportStudioPage from './pages/SupportStudioPage';

const VALID_PAGES = new Set([
  'catalog',
  'support-studio',
  'detail',
  'checkout',
  'orders',
  'returns',
  'dashboard',
]);

const PAGE_TITLES = {
  catalog: 'Shop Catalog | NexStore',
  'support-studio': 'Support & Policy AI Studio | NexStore',
  detail: 'Product Details | NexStore',
  checkout: 'Multi-Gateway Checkout | NexStore',
  orders: 'My Orders | NexStore',
  returns: 'Returns & RMA Portal | NexStore',
  dashboard: 'Operations & Governance Console | NexStore',
};

const getInitialPageFromHash = () => {
  if (typeof window === 'undefined') return 'catalog';
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (raw === 'detail') return 'catalog';
  return VALID_PAGES.has(raw) ? raw : 'catalog';
};

const AppContent = () => {
  const [currentPage, setCurrentPage] = useState(getInitialPageFromHash);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [preSelectedOrder, setPreSelectedOrder] = useState(null);
  const [supportOrderId, setSupportOrderId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAIOpen, setIsAIOpen] = useState(false);

  const navigateTo = (page) => {
    const next = VALID_PAGES.has(page) ? page : 'catalog';
    setCurrentPage(next);
    if (window.location.hash !== `#/${next}`) {
      window.location.hash = `#/${next}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    document.title = PAGE_TITLES[currentPage] || 'NexStore';
  }, [currentPage]);

  useEffect(() => {
    const onHashChange = () => {
      const next = getInitialPageFromHash();
      if (next === 'detail' && !selectedProduct) {
        setCurrentPage('catalog');
      } else {
        setCurrentPage(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [selectedProduct]);

  const handleSelectProduct = (product) => {
    setSelectedProduct(product);
    navigateTo('detail');
  };

  const handleNavigateToReturns = (order) => {
    setPreSelectedOrder(order);
    navigateTo('returns');
  };

  const handleAskSupportForOrder = (orderId) => {
    setSupportOrderId(orderId || '');
    navigateTo('support-studio');
  };

  return (
    <div className="app-container">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <Navbar
        currentPage={currentPage}
        onNavigate={navigateTo}
        onSearch={setSearchQuery}
        searchQuery={searchQuery}
        onOpenAI={() => setIsAIOpen(true)}
      />

      <main id="main-content" tabIndex={-1} className="main-content">
        {currentPage === 'catalog' && (
          <CatalogPage
            onSelectProduct={handleSelectProduct}
            searchQuery={searchQuery}
            onOpenAI={() => setIsAIOpen(true)}
            onNavigate={navigateTo}
          />
        )}

        {currentPage === 'support-studio' && (
          <SupportStudioPage
            initialOrderId={supportOrderId}
            onNavigate={navigateTo}
          />
        )}

        {currentPage === 'detail' && selectedProduct && (
          <ProductDetailPage
            product={selectedProduct}
            onBack={() => navigateTo('catalog')}
          />
        )}

        {currentPage === 'checkout' && (
          <CheckoutPage
            onBack={() => navigateTo('catalog')}
            onOrderComplete={(targetPage) => navigateTo(targetPage)}
          />
        )}

        {currentPage === 'orders' && (
          <OrdersPage
            onNavigateToReturns={handleNavigateToReturns}
            onAskSupportForOrder={handleAskSupportForOrder}
            onContinueShopping={() => navigateTo('catalog')}
          />
        )}

        {currentPage === 'returns' && (
          <ReturnsPortalPage
            preSelectedOrder={preSelectedOrder}
            onOpenSupportStudio={() => navigateTo('support-studio')}
          />
        )}

        {currentPage === 'dashboard' && <DashboardPage />}
      </main>

      <CartDrawer onNavigateToCheckout={() => navigateTo('checkout')} />

      <AIAssistantModal
        isOpen={isAIOpen}
        onClose={() => setIsAIOpen(false)}
        onOpenSupportStudio={() => navigateTo('support-studio')}
      />

      <AuthModal />
      <Toast />
      <Footer onNavigate={navigateTo} />
    </div>
  );
};

function App() {
  return (
    <ToastProvider>
      <ThemeProvider>
        <AuthProvider>
          <CartProvider>
            <AppContent />
          </CartProvider>
        </AuthProvider>
      </ThemeProvider>
    </ToastProvider>
  );
}

export default App;
