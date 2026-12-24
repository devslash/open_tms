import { toast } from 'sonner';
import { API_URL } from './api';

/**
 * Global fetch interceptor for the main TMS app.
 *
 * - Attaches `Authorization: Bearer <auth_token>` on every request to API_URL
 *   (unless a request already sets Authorization, e.g. portal logins with their
 *   own token scheme).
 * - On a 401 from API_URL, clears the main TMS session and redirects to /login
 *   with the current URL preserved as ?returnTo=...
 *
 * Carrier/customer portal fetches (carrier_token / customer_token) bring their
 * own Authorization header via per-page wrappers, so we never override them.
 *
 * Non-API requests pass through untouched.
 */

const MAIN_TMS_TOKEN_KEY = 'auth_token';
const MAIN_TMS_USER_KEY = 'auth_user';

function isApiRequest(url: string): boolean {
  if (API_URL) return url.startsWith(API_URL);
  if (url.startsWith('/api/')) return true;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

function requestAlreadyHasAuth(init: RequestInit | undefined, input: RequestInfo | URL): boolean {
  if (init?.headers) {
    const h = new Headers(init.headers as HeadersInit);
    if (h.has('Authorization')) return true;
  }
  if (typeof Request !== 'undefined' && input instanceof Request && input.headers.has('Authorization')) return true;
  return false;
}

function isPortalRoute(url: string): boolean {
  // Portals manage their own tokens — don't inject the main TMS token into them.
  return (
    url.includes('/api/v1/carrier-portal') ||
    url.includes('/api/v1/customer-portal') ||
    url.includes('/api/v1/customer-api')
  );
}

function isAuthPublicRoute(url: string, method: string = 'GET'): boolean {
  // Login / forgot-password / share links — no main TMS token needed.
  // Share routes carry their own viewer session token when they have one, and a 401 there
  // means the access code was wrong, not that the operator's session expired.
  //
  // Note: maps/api-key is NOT public - MapProvider only calls it when a main TMS token
  // exists, and the backend needs the token to resolve the caller's organization.
  if (
    url.includes('/api/v1/auth/login') ||
    url.includes('/api/v1/auth/forgot-password') ||
    url.includes('/api/v1/share/')
  ) {
    return true;
  }
  // Only the two branding reads are unauthenticated (see backend/src/routes/theme.ts).
  // Every theme write (PUT/DELETE /api/v1/theme, POST/DELETE /api/v1/theme/logo) and the
  // email-branding endpoints live in themeAdminRoutes behind the JWT scope, so they must
  // keep the Authorization header or the API answers "Authorization header required".
  if (url.includes('/api/v1/theme')) {
    const verb = method.toUpperCase();
    if (verb !== 'GET' && verb !== 'HEAD') return false;
    try {
      const path = new URL(url, window.location.origin).pathname;
      return path === '/api/v1/theme' || path === '/api/v1/theme/logo';
    } catch {
      return false;
    }
  }
  return false;
}

function currentPathForReturnTo(): string {
  const { pathname, search, hash } = window.location;
  const full = `${pathname}${search}${hash}`;
  // Avoid bouncing back to the login page itself.
  if (pathname === '/login' || pathname === '/forgot-password') return '/';
  return full || '/';
}

function redirectToLogin() {
  const returnTo = encodeURIComponent(currentPathForReturnTo());
  const loginUrl = `/login?returnTo=${returnTo}`;
  // Avoid ping-pong if we're already on the login page.
  if (window.location.pathname !== '/login') {
    window.location.assign(loginUrl);
  }
}

export function installAuthFetchInterceptor() {
  if ((window as any).__authFetchInstalled) return;
  (window as any).__authFetchInstalled = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async function patchedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

    // Only touch requests to our own API.
    if (!isApiRequest(url)) {
      return originalFetch(input, init);
    }

    // Attach Authorization for main TMS routes if we have a token and one isn't already set.
    const token = localStorage.getItem(MAIN_TMS_TOKEN_KEY);
    const method = (
      init?.method ?? (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
    ).toUpperCase();
    let finalInit = init;
    if (
      token &&
      !isPortalRoute(url) &&
      !isAuthPublicRoute(url, method) &&
      !requestAlreadyHasAuth(init, input)
    ) {
      const headers = new Headers(init?.headers as HeadersInit | undefined);
      headers.set('Authorization', `Bearer ${token}`);
      finalInit = { ...init, headers };
    }

    const res = await originalFetch(input, finalInit);

    // On 401 from main TMS routes, bounce to /login.
    if (res.status === 401 && !isPortalRoute(url) && !isAuthPublicRoute(url, method)) {
      localStorage.removeItem(MAIN_TMS_TOKEN_KEY);
      localStorage.removeItem(MAIN_TMS_USER_KEY);
      redirectToLogin();
    }

    // On 403 from a mutating main TMS request, surface a permission error.
    // (Reads are never permission-gated, so a 403 here is a blocked action.)
    if (res.status === 403 && !isPortalRoute(url) && !isAuthPublicRoute(url, method)) {
      const method = (
        finalInit?.method ?? (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
      ).toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        toast.error("You don't have permission to perform that action.");
      }
    }

    return res;
  };
}

export function logout() {
  localStorage.removeItem(MAIN_TMS_TOKEN_KEY);
  localStorage.removeItem(MAIN_TMS_USER_KEY);
  window.location.assign('/login');
}
