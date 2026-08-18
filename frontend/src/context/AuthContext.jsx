import { createContext, useContext, useEffect, useState } from 'react';
import api from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [organization, setOrganization] = useState(null);
  const [loading, setLoading] = useState(true);

  async function refreshMe() {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      setOrganization(data.organization);
    } catch {
      setUser(null);
      setOrganization(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = localStorage.getItem('pravas_token');
    if (token) refreshMe();
    else setLoading(false);
  }, []);

  async function login(identifier, password) {
    const { data } = await api.post('/auth/login', { identifier, password });
    localStorage.setItem('pravas_token', data.token);
    localStorage.setItem('pravas_user', JSON.stringify(data.user));
    await refreshMe();
    return data;
  }

  async function signupOrg(payload) {
    const { data } = await api.post('/auth/signup-org', payload);
    localStorage.setItem('pravas_token', data.token);
    localStorage.setItem('pravas_user', JSON.stringify(data.user));
    await refreshMe();
    return data;
  }

  function logout() {
    localStorage.removeItem('pravas_token');
    localStorage.removeItem('pravas_user');
    setUser(null);
    setOrganization(null);
    window.location.href = '/login';
  }

  return (
    <AuthContext.Provider value={{ user, organization, loading, login, signupOrg, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
