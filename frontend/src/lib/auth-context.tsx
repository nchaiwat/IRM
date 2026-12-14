'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
import { UserMe } from '@/types';
import {
  CIAM_BASE_URL_STORAGE_KEY,
  LAUNCH_ORIGIN_KEY,
  REAUTH_REASON_KEY,
} from './idle-logout';

interface AuthContextType {
  user: UserMe | null;
  loading: boolean;
  login: (accessToken: string, refreshToken: string) => Promise<void>;
  logout: () => void;
  hasPermission: (menuPath: string, action?: 'view' | 'create' | 'edit' | 'delete') => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: async () => {},
  logout: () => {},
  hasPermission: () => false,
  refreshUser: async () => {},
});

export const getLandingPage = (user: UserMe | null): string => {
  if (!user) return '/login';
  const isAdmin = user.group_name?.toLowerCase() === 'admin';

  // 1. Group custom landing page if set and valid
  if (user.default_page && user.default_page.startsWith('/')) {
    if (isAdmin) return user.default_page;
    const targetPerm = user.permissions?.find(
      (p) => p.menu_path && (p.menu_path === user.default_page || user.default_page!.startsWith(p.menu_path))
    );
    if (targetPerm && targetPerm.can_view) {
      return user.default_page;
    }
  }

  // 2. Try default dashboard if permitted or admin
  if (isAdmin) return '/dashboard';
  const dashPerm = user.permissions?.find((p) => p.menu_path === '/dashboard');
  if (dashPerm && dashPerm.can_view) return '/dashboard';

  // 3. Smart fallback: find the first accessible menu in user permissions
  const firstAllowed = user.permissions?.find(
    (p) => p.can_view && p.menu_path && p.menu_path !== '/'
  );
  if (firstAllowed && firstAllowed.menu_path) {
    return firstAllowed.menu_path;
  }

  return '/calendar';
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<UserMe | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchUser = async () => {
    const token = localStorage.getItem('irm_access_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await api.get<UserMe>('/api/auth/me');
      setUser(res.data);
    } catch (err) {
      console.error('Failed to fetch user me:', err);
      setUser(null);
      localStorage.removeItem('irm_access_token');
      localStorage.removeItem('irm_refresh_token');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
    // Cache Central IAM portal URL only when SSO is enabled
    api.get('/api/auth/sso/config')
      .then((res) => {
        if (typeof window !== 'undefined') {
          if (res.data?.sso_enabled && res.data?.ciam_base_url) {
            const cleanBaseUrl = String(res.data.ciam_base_url).replace(/\/+$/, '');
            localStorage.setItem('irm_ciam_portal_url', cleanBaseUrl + '/portal');
            localStorage.setItem(CIAM_BASE_URL_STORAGE_KEY, cleanBaseUrl);
          } else {
            localStorage.removeItem('irm_ciam_portal_url');
            localStorage.removeItem(CIAM_BASE_URL_STORAGE_KEY);
          }
        }
      })
      .catch(() => {});
  }, []);

  const login = async (accessToken: string, refreshToken: string) => {
    localStorage.setItem('irm_access_token', accessToken);
    localStorage.setItem('irm_refresh_token', refreshToken);
    localStorage.setItem('irm_last_activity_at', String(Date.now()));
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(REAUTH_REASON_KEY);
    }
    try {
      const res = await api.get<UserMe>('/api/auth/me');
      setUser(res.data);
      const target = getLandingPage(res.data);
      router.push(target);
    } catch (err) {
      console.error('Failed to fetch user during login:', err);
      await fetchUser();
      router.push('/dashboard');
    }
  };

  const logout = () => {
    const authProvider = typeof window !== 'undefined' ? localStorage.getItem('irm_auth_provider') : null;
    const launchOrigin = typeof window !== 'undefined' ? localStorage.getItem(LAUNCH_ORIGIN_KEY) : null;
    const token = typeof window !== 'undefined' ? localStorage.getItem('irm_access_token') : null;
    const ciamBaseUrl =
      (typeof window !== 'undefined' && localStorage.getItem(CIAM_BASE_URL_STORAGE_KEY)) || '';

    if (token && typeof window !== 'undefined') {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        keepalive: true,
      }).catch(() => {});
    }

    if (typeof window !== 'undefined') {
      localStorage.removeItem('irm_access_token');
      localStorage.removeItem('irm_refresh_token');
      localStorage.removeItem('irm_auth_provider');
      localStorage.removeItem(LAUNCH_ORIGIN_KEY);
      localStorage.removeItem('irm_last_activity_at');
    }
    setUser(null);

    if (authProvider === 'sso' && ciamBaseUrl && typeof window !== 'undefined') {
      const cleanBase = ciamBaseUrl.replace(/\/+$/, '');
      const spokeLoginUrl = `${window.location.origin}/login`;
      if (launchOrigin === 'portal') {
        window.location.href = `${cleanBase}/api/v1/oauth/logout?return_to_portal=1&post_logout_redirect_uri=${encodeURIComponent(spokeLoginUrl)}`;
      } else {
        window.location.href = `${cleanBase}/api/v1/oauth/logout?full_logout=1&post_logout_redirect_uri=${encodeURIComponent(spokeLoginUrl)}`;
      }
    } else {
      router.push('/login');
    }
  };

  const hasPermission = (menuPath: string, action: 'view' | 'create' | 'edit' | 'delete' = 'view'): boolean => {
    if (!user) return false;
    if (user.group_name?.toLowerCase() === 'admin') return true;

    const perm = user.permissions.find((p) => p.menu_path === menuPath);
    if (!perm) return false;

    if (action === 'view') return perm.can_view;
    if (action === 'create') return perm.can_create;
    if (action === 'edit') return perm.can_edit;
    if (action === 'delete') return perm.can_delete;
    return false;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        hasPermission,
        refreshUser: fetchUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
