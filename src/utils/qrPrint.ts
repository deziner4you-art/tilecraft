import QRCode from 'qrcode';
import { Product } from '../tileModuleTypes';
import { PRICING_UNIT_LABEL } from './estimate';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Opens a print-ready QR label sheet for the given products (for showroom display boards). */
export async function printProductQrLabels(products: Product[], shopName: string, publicUrl: string, storeSlug?: string) {
  const base = (publicUrl || window.location.origin).replace(/\/+$/, '');
  const storeParam = storeSlug && storeSlug !== 'default' ? `&store=${encodeURIComponent(storeSlug)}` : '';
  const cards = await Promise.all(products.map(async (p) => {
    const url = `${base}/?product=${encodeURIComponent(p.id)}${storeParam}`;
    const img = await QRCode.toDataURL(url, { margin: 1, width: 260 });
    const unit = PRICING_UNIT_LABEL[p.pricingMode || 'PER_BOX'].short;
    return `
      <div class="card">
        <div class="shop">${esc(shopName)}</div>
        <img src="${img}" />
        <div class="name">${esc(p.name)}</div>
        <div class="price">PKR ${Math.round(p.boxPrice).toLocaleString()} / ${esc(unit)}</div>
        <div class="hint">Scan to calculate tiles &amp; get a quote</div>
      </div>`;
  }));

  const w = window.open('', '_blank');
  if (!w) { alert('Please allow pop-ups to print QR labels.'); return; }
  w.document.write(`<!doctype html><html><head><title>QR Labels</title><style>
    body{font-family:Arial,sans-serif;margin:16px}
    .grid{display:flex;flex-wrap:wrap;gap:12px}
    .card{width:260px;border:2px solid #222;border-radius:12px;padding:12px;text-align:center;page-break-inside:avoid}
    .shop{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#555}
    .card img{width:200px;height:200px}
    .name{font-size:16px;font-weight:700;margin-top:4px}
    .price{font-size:14px;margin-top:2px}
    .hint{font-size:11px;color:#666;margin-top:6px}
  </style></head><body><div class="grid">${cards.join('')}</div>
  <script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`);
  w.document.close();
}
