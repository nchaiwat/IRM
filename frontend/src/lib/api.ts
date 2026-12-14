import axios from 'axios';
import {
  CIAM_BASE_URL_STORAGE_KEY,
  LAUNCH_ORIGIN_KEY,
  triggerCoordinatedIdleLogout,
} from './idle-logout';

// In browser, use relative path '' so requests go to current origin (/api/...)
// On server-side (SSR), use internal container URL
const API_BASE = typeof window !== 'undefined' ? '' : (process.env.NEXT_PUBLIC_API_URL || 'http://irm-backend:8000');

export const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach token & Anti-Cache for GET requests
api.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('irm_access_token');
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      // Anti-Cache Guard: Ensure browsers/proxies always fetch fresh data on GET requests
      if (!config.method || config.method.toLowerCase() === 'get') {
        config.headers = config.headers || {};
        config.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
        config.headers['Pragma'] = 'no-cache';
        config.headers['Expires'] = '0';
        config.params = {
          ...config.params,
          _t: Date.now(),
        };
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: handle 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      const isLoginPage = window.location.pathname === '/login';
      const isAuthCallback = window.location.pathname === '/auth/callback';
      if (!isLoginPage && !isAuthCallback) {
        const expiredReason = error.response?.headers?.['x-session-expired'];
        const authProvider = localStorage.getItem('irm_auth_provider');
        const launchOrigin = localStorage.getItem(LAUNCH_ORIGIN_KEY);
        const ciamBaseUrl = localStorage.getItem(CIAM_BASE_URL_STORAGE_KEY) || '';
        const currentPath = window.location.pathname || '/dashboard';

        if (expiredReason === 'idle_timeout') {
          triggerCoordinatedIdleLogout(currentPath);
        } else {
          localStorage.removeItem('irm_access_token');
          localStorage.removeItem('irm_refresh_token');
          localStorage.removeItem('irm_auth_provider');
          localStorage.removeItem(LAUNCH_ORIGIN_KEY);
          localStorage.removeItem('irm_last_activity_at');

          if (authProvider === 'sso' && ciamBaseUrl) {
            const cleanBase = ciamBaseUrl.replace(/\/+$/, '');
            const spokeLoginUrl = `${window.location.origin}/login`;
            if (launchOrigin === 'portal') {
              window.location.href = `${cleanBase}/api/v1/oauth/logout?return_to_portal=1&post_logout_redirect_uri=${encodeURIComponent(spokeLoginUrl)}`;
            } else {
              window.location.href = `${cleanBase}/api/v1/oauth/logout?full_logout=1&post_logout_redirect_uri=${encodeURIComponent(spokeLoginUrl)}`;
            }
          } else {
            window.location.href = '/login';
          }
        }
      }
    }
    return Promise.reject(error);
  }
);
