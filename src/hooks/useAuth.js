import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '../services/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/api/auth/profile');
      setUser(res?.data?.trainer || null);
    } catch (e) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function login(email, password) {
    setError(null);
    try {
      await apiClient.post('/api/auth/login', { email, password });
      await loadProfile();
      return true;
    } catch (e) {
      setError(e.payload?.error?.message || e.message);
      return false;
    }
  }

  async function logout() {
    try { await apiClient.post('/api/auth/logout'); } catch { /* ignore */ }
    setUser(null);
  }

  const value = { user, loading, error, login, logout };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
