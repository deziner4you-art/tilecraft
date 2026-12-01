/// <reference types="vite/client" />

export const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');

/** Active public storefront slug from ?store=<slug> */
export function getStoreSlug(): string {
  try {
    return new URLSearchParams(window.location.search).get('store')?.trim().toLowerCase() || '';
  } catch {
    return '';
  }
}

export function withStoreQuery(path: string): string {
  const slug = getStoreSlug();
  if (!slug) return `${API_URL}${path}`;
  return `${API_URL}${path}${path.includes('?') ? '&' : '?'}store=${encodeURIComponent(slug)}`;
}
