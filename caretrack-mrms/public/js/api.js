/* ===================================================================
   Tiny API client for the MRMS frontend.
   Handles the auth token, JSON encoding and error surfacing.
   =================================================================== */
(function () {
  const TOKEN_KEY = 'caretrack_token';
  const USER_KEY = 'caretrack_user';

  function getToken() { return localStorage.getItem(TOKEN_KEY); }
  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
  function getUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); }
    catch { return null; }
  }
  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function request(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    const res = await fetch('/api' + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401) {
      // session expired / invalid -> force re-login
      clearSession();
      if (!path.startsWith('/auth/login')) {
        window.dispatchEvent(new CustomEvent('auth:expired'));
      }
    }

    let data = null;
    const text = await res.text();
    if (text) { try { data = JSON.parse(text); } catch { data = text; } }

    if (!res.ok) {
      const message = (data && data.error) || 'Request failed (' + res.status + ')';
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  window.api = {
    getToken, getUser, setSession, clearSession,
    login: (username, password) => request('POST', '/auth/login', { username, password }),
    me: () => request('GET', '/auth/me'),
    get: (p) => request('GET', p),
    post: (p, b) => request('POST', p, b),
    put: (p, b) => request('PUT', p, b),
    del: (p) => request('DELETE', p),
    buildQuery: (params) => {
      const q = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v))
        .join('&');
      return q ? '?' + q : '';
    },
  };
})();
