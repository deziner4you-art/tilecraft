import { API_URL } from './api';
import { authHeaders } from './authFetch';

const API_ORIGIN = API_URL.replace(/\/api\/?$/, '');

/** Resolves relative `/uploads/...` URLs against the backend origin (supports separate backend subdomains). */
export function resolveMediaUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/uploads/')) return `${API_ORIGIN}${url}`;
  return url;
}

/** Uploads an image File to `/api/upload` and returns its `/uploads/...` URL (falls back to data URL if upload fails). */
export async function uploadImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  try {
    const res = await fetch(`${API_URL}/upload`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ dataUrl }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.url) return data.url;
    }
  } catch (e) {
    console.warn('Upload endpoint unavailable, falling back to inline image:', e);
  }
  return dataUrl;
}
