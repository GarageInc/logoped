const REDIRECT_KEY = 'mama-spa-redirect';

export function isAdminLocation(location: Pick<Location, 'pathname' | 'search'> = window.location) {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin' || path.endsWith('/admin')) return true;
  return new URLSearchParams(location.search).get('admin') === '1';
}

export function restoreSpaRedirect() {
  try {
    const saved = sessionStorage.getItem(REDIRECT_KEY);
    if (!saved) return;
    sessionStorage.removeItem(REDIRECT_KEY);
    const url = new URL(saved);
    if (url.origin !== window.location.origin) return;
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    sessionStorage.removeItem(REDIRECT_KEY);
  }
}
