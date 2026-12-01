/// <reference types="vite/client" />

export const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');

/** Active public storefront slug from ?store=<slug>, falling back to logged-in shop owner's slug. */
export function getStoreSlug(): string {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('store')?.trim().toLowerCase();
    if (fromUrl) return fromUrl;
    const rawUser = localStorage.getItem('tile_auth_user');
    if (rawUser) {
      const u = JSON.parse(rawUser);
      if (u?.role !== 'SUPER_ADMIN' && u?.storeSlug && u.storeSlug !== 'default') {
        return String(u.storeSlug).trim().toLowerCase();
      }
    }
    return '';
  } catch {
    return '';
  }
}

export function withStoreQuery(path: string): string {
  const slug = getStoreSlug();
  if (!slug) return `${API_URL}${path}`;
  return `${API_URL}${path}${path.includes('?') ? '&' : '?'}store=${encodeURIComponent(slug)}`;
}
