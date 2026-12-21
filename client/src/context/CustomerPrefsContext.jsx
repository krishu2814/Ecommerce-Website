import React, { createContext, useContext, useState, useEffect } from 'react';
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

  const subscribeRestockAlert = (product) => {
    const id = getPid(product);
    if (!id) return;
    setRestockProductIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    addToast(`Restock alert enabled for ${product.name || 'this item'}!`, 'success');
  };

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
