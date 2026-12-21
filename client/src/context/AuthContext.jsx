import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('nexstore_token'));
  const [loading, setLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('signin');
  const { addToast } = useToast();

  useEffect(() => {
    const fetchProfile = async () => {
      const storedToken = localStorage.getItem('nexstore_token');
      const storedUser = localStorage.getItem('nexstore_user');
      if (storedToken) {
        if (storedUser) {
          try {
            setUser(JSON.parse(storedUser));
          } catch {
            // Ignore malformed local state
          }
        }
        try {
          const res = await api.get('/auth/profile');
          if (res.data?.data) {
            setUser(res.data.data);
            localStorage.setItem('nexstore_user', JSON.stringify(res.data.data));
          }
        } catch (err) {
          if (err?.response?.status === 401) {
            localStorage.removeItem('nexstore_token');
            localStorage.removeItem('nexstore_user');
            setToken(null);
            setUser(null);
          }
        }
      }
      setLoading(false);
    };

    fetchProfile();
  }, []);

  const signin = async (email, password) => {
    try {
      const res = await api.post('/auth/signin', { email, password });
      const jwtToken = res.data?.data?.token;
      const userData = res.data?.data?.user || { name: email.split('@')[0], email, role: 'customer' };

      if (!jwtToken) {
        throw new Error('Authentication server did not return a valid session token.');
      }

      localStorage.setItem('nexstore_token', jwtToken);
      localStorage.setItem('nexstore_user', JSON.stringify(userData));
      setToken(jwtToken);
      setUser(userData);
      setIsAuthModalOpen(false);
      addToast(`Signed in as ${userData.name || userData.email}`, 'success');
      return { success: true };
    } catch (error) {
      const msg = error.response?.data?.message || error.response?.data?.error || error.message || 'Sign in failed';
      addToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  const signup = async ({ name, email, password, role = 'customer' }) => {
    const safeRole = role === 'vendor' ? 'vendor' : 'customer';
    try {
      const res = await api.post('/auth/signup', { name, email, password, role: safeRole });
      const jwtToken = res.data?.data?.token;
      const userData = res.data?.data?.user || { name: name || email.split('@')[0], email, role: safeRole };

      if (!jwtToken) {
        throw new Error('Registration did not return a valid session token.');
      }

      localStorage.setItem('nexstore_token', jwtToken);
      localStorage.setItem('nexstore_user', JSON.stringify(userData));
      setToken(jwtToken);
      setUser(userData);
      setIsAuthModalOpen(false);
      addToast('Account created and signed in!', 'success');
      return { success: true };
    } catch (error) {
      const msg = error.response?.data?.message || error.response?.data?.error || error.message || 'Registration failed';
      addToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  const logout = () => {
    localStorage.removeItem('nexstore_token');
    localStorage.removeItem('nexstore_user');
    setToken(null);
    setUser(null);
    addToast('You have been signed out.', 'info');
  };

  const openAuthModal = (mode = 'signin') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: !!user,
        isAuthModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        signin,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
