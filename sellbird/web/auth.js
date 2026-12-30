// ── Dashboard authorisation ──
//
// The bundled application shares its verified CIT session cookie across both
// dashboards. Standalone installations and API clients retain bearer tokens.
// Credentials are sent only to this origin.

const LOCAL_DASHBOARD_OPEN = globalThis.document?.querySelector('meta[name="cit-local-dashboard"]')?.content === 'open';

const AUTH_KEY = 'sellbird-dashboard-token';
// The key under Harvey, CIT's old name: a tab open across the update
// keeps its token instead of being signed out.
const LEGACY_AUTH_KEY = 'harvey-dashboard-token';
const AUTH_TOKEN_RE = /^[A-Za-z0-9_-]{43,128}$/;

// A sign-in link from the agent's browser pane carries a one-use code, not
// the token. It is swapped once for a pane session before any other request
// goes out; a used or expired code leaves the tab locked. (Declared before
// the fragment is read, which may set it.)
var _pendingSignIn = null;
var signInFailed = false;     // the link's code was used already or expired

function takeFragmentToken() {
  const hash = window.location.hash || '';
  if (!hash) return false;
  const params = new URLSearchParams(hash.slice(1));
  const token = params.get('token');
  const code = params.get('code');
  // A fragment with no token or code names a screen ("#outbox"): leave it for app.js.
  if (token === null && code === null) return false;
  // The page to open after a sign-in link: a screen name, or person/<id>.
  const page = (params.get('page') || '').replace(/[^a-z0-9_\/-]/gi, '');
  history.replaceState(null, '', window.location.pathname + window.location.search + (page ? '#' + page : ''));
  if (token && AUTH_TOKEN_RE.test(token)) setAuthToken(token);
  if (code && AUTH_TOKEN_RE.test(code)) { signInFailed = false; _pendingSignIn = redeemSignInCode(code); }
  return true;
}
takeFragmentToken();

const NATIVE_LINKEDIN = globalThis.document?.querySelector('meta[name="sellbird-linkedin"]')?.content === 'native';
var LINKEDIN_SIGNIN = globalThis.document?.querySelector('meta[name="sellbird-shared-signin"]')?.content === 'linkedgrow';

// A new link opened in a pane that already shows the dashboard changes only
// the #fragment: take its code too, then show the page it names.
if (window.addEventListener) window.addEventListener('hashchange', () => {
  if (!takeFragmentToken()) return;
  Promise.resolve(_pendingSignIn).then(() => {
    if (typeof showTab === 'function' && typeof fromHash === 'function') showTab(fromHash(), {fromHash: true});
  });
});

function redeemSignInCode(code) {
  return fetch('/api/pane/redeem', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({code: code}),
    mode: 'same-origin', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'same-origin',
  }).then(r => r.ok ? r.json() : null).then(d => {
    if (d && d.token) setAuthToken(d.token);
    else signInFailed = true;
  }).catch(() => {}).finally(() => { _pendingSignIn = null; });
}

function authToken() {
  try {
    let token = sessionStorage.getItem(AUTH_KEY);
    if (!token) {
      token = sessionStorage.getItem(LEGACY_AUTH_KEY);
      if (token) { sessionStorage.setItem(AUTH_KEY, token); sessionStorage.removeItem(LEGACY_AUTH_KEY); }
    }
    return token || '';
  } catch { return ''; }
}

function setAuthToken(token) {
  if (!AUTH_TOKEN_RE.test(token || '')) return false;
  try { sessionStorage.setItem(AUTH_KEY, token); return true; } catch { return false; }
}

function clearAuthToken() {
  try { sessionStorage.removeItem(AUTH_KEY); } catch { /* ignore */ }
}

// A same-origin URL for an absolute path ("/api/..."), or null.
function sameOriginUrl(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') ||
      path.includes('\\')) return null;
  let url;
  try { url = new URL(path, window.location.origin); } catch { return null; }
  return url.origin === window.location.origin ? url : null;
}

// fetch() for this dashboard's own API, with the token attached. Refuses
// anything that isn't same-origin, and never follows redirects.
function authFetch(path, opts) {
  if (_pendingSignIn) return _pendingSignIn.then(() => authFetch(path, opts));
  const url = sameOriginUrl(path);
  if (!url) return Promise.reject(new Error('refusing to send the dashboard token off-origin'));
  const o = Object.assign({}, opts || {});
  const headers = new Headers(o.headers || {});
  const token = (LOCAL_DASHBOARD_OPEN || LINKEDIN_SIGNIN) ? '' : authToken();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  o.headers = headers;
  o.mode = 'same-origin';
  const linkingSignIn = NATIVE_LINKEDIN && url.pathname === '/api/linkedgrow/signin' && o.method === 'POST';
  o.credentials = linkingSignIn || (LINKEDIN_SIGNIN && !token) ? 'same-origin' : 'omit';
  o.cache = 'no-store';
  o.redirect = 'error';
  // Not 'no-referrer': per the Fetch spec that makes a POST's Origin "null"
  // (Safari follows it), and the guard then refuses every action.
  o.referrerPolicy = 'same-origin';
  return fetch(url.href, o);
}


// Sign out using the application's existing CSRF-protected Auth.js endpoint.
async function signOutCITSession() {
  if (!NATIVE_LINKEDIN || !LINKEDIN_SIGNIN) throw new Error('Common sign-in is unavailable.');
  const options = {credentials:'same-origin',mode:'same-origin',cache:'no-store',redirect:'error'};
  const response = await fetch('/api/auth/csrf', options);
  if (!response.ok) throw new Error('Could not sign out.');
  const {csrfToken} = await response.json();
  if (typeof csrfToken !== 'string' || !csrfToken) throw new Error('Could not sign out.');
  const result = await fetch('/api/auth/signout', {
    ...options, method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded','X-Auth-Return-Redirect':'1'},
    body:new URLSearchParams({csrfToken,callbackUrl:'/sign-in'}),
  });
  if (!result.ok) throw new Error('Could not sign out.');
  clearAuthToken();
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel('next-auth');
    channel.postMessage({event:'session',data:{trigger:'signout'}});
    channel.close();
  }
}
