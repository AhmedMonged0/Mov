// ==========================================================================
// MOVORA ADMIN SECURITY & HIDDEN PORTAL SESSION HELPERS
// ==========================================================================

export const ADMIN_PORTAL_PATH = '/mv-portal-9x4k';
export const ADMIN_LOGIN_PATH = '/mv-portal-9x4k/gate';

const ADMIN_TOKEN_KEY = 'movora_admin_jwt_v3';

export function isAdminPath(pathname = '') {
  const path = pathname || (typeof window !== 'undefined' ? window.location.pathname : '');
  return path.startsWith(ADMIN_PORTAL_PATH);
}

export function getAdminToken() {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

export function setAdminToken(token) {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch (e) {}
}

export function clearAdminToken() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    // Remove legacy weak keys if present
    localStorage.removeItem('movora_admin_auth_token');
    localStorage.removeItem('movora_admin_secret_v2');
  } catch (e) {}
}

export function getAdminAuthHeaders() {
  const token = getAdminToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-admin-token'] = token;
  }
  return headers;
}

