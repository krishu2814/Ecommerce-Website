import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const CustomerPrefsContext = createContext(null);

const readStoredArray = (key) => {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const CustomerPrefsProvider = ({ children }) => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { addToast } = useToast();

  const [wishlistIds, setWishlistIds] = useState(() => readStoredArray('nexstore_wishlist'));
  const [compareItems, setCompareItems] = useState(() => readStoredArray('nexstore_compare'));
  const [restockProductIds, setRestockProductIds] = useState(() =>
    readStoredArray('nexstore_restock_alerts')
  );
  const [isCompareOpen, setIsCompareOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('nexstore_wishlist', JSON.stringify(wishlistIds));
  }, [wishlistIds]);

  useEffect(() => {
    localStorage.setItem('nexstore_compare', JSON.stringify(compareItems));
  }, [compareItems]);

  useEffect(() => {
    localStorage.setItem('nexstore_restock_alerts', JSON.stringify(restockProductIds));
  }, [restockProductIds]);

  const fetchBackendRestockAlerts = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await api.get('/notifications/restock-alerts');
      const subs = Array.isArray(res.data?.data) ? res.data.data : [];
      const activeIds = subs
        .filter((s) => s.status === 'ACTIVE' && s.productId)
        .map((s) => String(s.productId));
      setRestockProductIds(activeIds);
    } catch {
      // Keep local list if offline
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchBackendRestockAlerts();
    } else {
      setRestockProductIds([]);
    }
  }, [isAuthenticated, fetchBackendRestockAlerts]);

  const getPid = (p) => String(p?._id || p?.id || p?.productId || '');

  const isWishlisted = (productOrId) => {
    const id = typeof productOrId === 'string' ? productOrId : getPid(productOrId);
    return wishlistIds.includes(id);
  };

  const toggleWishlist = (product) => {
    const id = getPid(product);
    if (!id) return;
    setWishlistIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      addToast(
        exists ? `Removed ${product.name || 'item'} from wishlist` : `Saved ${product.name || 'item'} to wishlist`,
        exists ? 'info' : 'success'
      );
      return next;
    });
  };

  const isCompared = (productOrId) => {
    const id = typeof productOrId === 'string' ? productOrId : getPid(productOrId);
    return compareItems.some((item) => getPid(item) === id);
  };

  const toggleCompare = (product) => {
    const id = getPid(product);
    if (!id) return;
    setCompareItems((prev) => {
      const exists = prev.some((item) => getPid(item) === id);
      if (exists) {
        addToast(`Removed ${product.name || 'item'} from comparison`, 'info');
        return prev.filter((item) => getPid(item) !== id);
      }
      if (prev.length >= 3) {
        addToast('You can compare up to 3 products side-by-side.', 'warning');
        return prev;
      }
      addToast(`Added ${product.name || 'item'} to comparison (${prev.length + 1}/3)`, 'success');
      return [...prev, product];
    });
  };

  const removeFromCompare = (id) => {
    setCompareItems((prev) => prev.filter((item) => getPid(item) !== String(id)));
  };

  const clearCompare = () => {
    setCompareItems([]);
    setIsCompareOpen(false);
  };

  const hasRestockAlert = (productId) => restockProductIds.includes(String(productId));

  const subscribeRestockAlert = async (product) => {
    const id = getPid(product);
    if (!id) return;

    if (!isAuthenticated) {
      addToast('Sign in to activate live SSE & RabbitMQ back-in-stock alerts.', 'info');
      openAuthModal('signin');
      return;
    }

    try {
      await api.post('/notifications/restock-alerts', {
        productId: id,
        productName: product.name || product.title || 'Product',
      });
      setRestockProductIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      addToast(`Back-in-stock alert active for ${product.name || 'this item'}!`, 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Unable to register restock alert.', 'error');
    }
  };

  const unsubscribeRestockAlert = async (product) => {
    const id = getPid(product);
    if (!id) return;

    if (isAuthenticated) {
      try {
        await api.delete(`/notifications/restock-alerts/${encodeURIComponent(id)}`);
      } catch (err) {
        addToast(err?.response?.data?.message || 'Unable to remove restock alert.', 'error');
        return;
      }
    }
    setRestockProductIds((prev) => prev.filter((item) => item !== id));
    addToast('Restock alert removed.', 'info');
  };

  const markProductRestocked = useCallback((productId) => {
    const id = String(productId || '');
    if (!id) return;
    setRestockProductIds((prev) => prev.filter((item) => item !== id));
  }, []);

  return (
    <CustomerPrefsContext.Provider
      value={{
        wishlistIds,
        isWishlisted,
        toggleWishlist,
        compareItems,
        isCompared,
        toggleCompare,
        removeFromCompare,
        clearCompare,
        isCompareOpen,
        setIsCompareOpen,
        hasRestockAlert,
        subscribeRestockAlert,
        unsubscribeRestockAlert,
        markProductRestocked,
        refreshRestockAlerts: fetchBackendRestockAlerts,
      }}
    >
      {children}
    </CustomerPrefsContext.Provider>
  );
};

export const useCustomerPrefs = () => {
  const ctx = useContext(CustomerPrefsContext);
  if (!ctx) throw new Error('useCustomerPrefs must be used within CustomerPrefsProvider');
  return ctx;
};
