export const REAUTH_REASON_KEY = 'irm_reauth_reason';
export const CIAM_BASE_URL_STORAGE_KEY = 'irm_ciam_base_url';
export const AUTH_PROVIDER_KEY = 'irm_auth_provider';
export const LAUNCH_ORIGIN_KEY = 'irm_launch_origin';
export const PENDING_LAUNCH_ORIGIN_KEY = 'irm_pending_launch_origin';

export function triggerCoordinatedIdleLogout(currentPath?: string, explicitCiamBaseUrl?: string): void {
  if (typeof window === 'undefined') return;

  const token = localStorage.getItem('irm_access_token');
  const authProvider = localStorage.getItem(AUTH_PROVIDER_KEY);
  const storedBaseUrl = localStorage.getItem(CIAM_BASE_URL_STORAGE_KEY) || '';
  const ciamBaseUrl = (explicitCiamBaseUrl || storedBaseUrl).trim().replace(/\/+$/, '');

  if (token) {
    fetch('/api/auth/logout?reason=idle_timeout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      keepalive: true,
    }).catch(() => {});
  }

  localStorage.removeItem('irm_access_token');
  localStorage.removeItem('irm_refresh_token');
  localStorage.removeItem(AUTH_PROVIDER_KEY);
  localStorage.removeItem(LAUNCH_ORIGIN_KEY);
  localStorage.removeItem('irm_last_activity_at');
  sessionStorage.removeItem('sso_code_verifier');
  sessionStorage.removeItem('sso_state');
  sessionStorage.removeItem(PENDING_LAUNCH_ORIGIN_KEY);
  sessionStorage.setItem(REAUTH_REASON_KEY, 'idle_timeout');

  const safePath = currentPath || window.location.pathname || '/dashboard';
  const spokeLoginUrl = `${window.location.origin}/login?reason=idle_timeout&redirect_uri=${encodeURIComponent(safePath)}`;

  if (authProvider === 'sso' && ciamBaseUrl) {
    window.location.href = `${ciamBaseUrl}/api/v1/oauth/logout?full_logout=1&reason=idle_timeout&post_logout_redirect_uri=${encodeURIComponent(spokeLoginUrl)}`;
  } else {
    window.location.href = spokeLoginUrl;
  }
}
