import { API_URL } from './api';
import { authHeaders } from './authFetch';

const API_ORIGIN = API_URL.replace(/\/api\/?$/, '');

/** Resolves relative `/uploads/...` URLs against the backend origin (supports separate backend subdomains). */
export function resolveMediaUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/uploads/')) return `${API_ORIGIN}${url}`;
  return url;
}

/**
 * Normalizes & compresses large images (especially big camera JPGs) via canvas
 * to max 1600px JPEG (quality 0.85) so uploads are fast, reliable, and mobile-friendly.
 */
function compressImage(file: File, maxDim = 1600, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      // Keep small GIFs/WebPs/PNGs under 800KB untouched to preserve animation/transparency
      if (file.size <= 800 * 1024 && /^data:image\/(gif|webp|png);base64,/i.test(rawDataUrl)) {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl); // fallback to raw if browser can't decode into canvas
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(rawDataUrl); return; }
        ctx.drawImage(img, 0, 0, width, height);
        const outMime = file.type === 'image/png' && file.size <= 1.5 * 1024 * 1024 ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outMime, quality));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/** Uploads an image File to `/api/upload` and returns its `/uploads/...` URL. */
export async function uploadImageFile(file: File): Promise<string> {
  const dataUrl = await compressImage(file);
  const res = await fetch(`${API_URL}/upload`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ dataUrl }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Image upload failed (HTTP ${res.status})`);
  }
  return data.url;
}
