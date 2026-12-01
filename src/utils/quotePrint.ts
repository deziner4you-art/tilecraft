import { CartItem, ShopSettings } from '../tileModuleTypes';
import { PRICING_UNIT_LABEL } from './estimate';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

/** Opens a clean print-ready / Save-as-PDF Customer Quote sheet. */
export function printCustomerQuote(
  items: CartItem[],
  shop: ShopSettings,
  customer?: { name?: string; phone?: string }
) {
  if (!items.length) return;
  const total = items.reduce((s, it) => s + it.calculated.totalPrice, 0);
  const rows = items.map((it, idx) => {
    const mode = it.product.pricingMode || 'PER_BOX';
    const unit = PRICING_UNIT_LABEL[mode].short;
    const areaM2 = (it.calculated.totalArea / 1_000_000).toFixed(2);
    const qty = `${it.calculated.quantity ?? it.calculated.boxesNeeded} ${it.calculated.unitLabel ?? 'boxes'}`;
    const waste = it.calculated.wastagePercent !== undefined ? `+${it.calculated.wastagePercent}% wastage` : '';
    return `<tr>
      <td>${idx + 1}</td>
      <td>
        <b>${esc(it.product.name)}</b>
        <div class="sub">${it.isFloorOnly ? 'Floor' : 'Walls'} · Net ${areaM2} m² ${waste ? `· ${waste}` : ''}</div>
      </td>
      <td>${esc(qty)}<div class="sub">${it.calculated.tilesNeeded} pcs</div></td>
      <td class="r">${money(it.product.boxPrice)} / ${esc(unit)}</td>
      <td class="r"><b>${money(it.calculated.totalPrice)}</b></td>
    </tr>`;
  }).join('');

  const w = window.open('', '_blank');
  if (!w) { alert('Please allow pop-ups to print/download your PDF quote.'); return; }
  w.document.write(`<!doctype html><html><head><title>Tile Estimate — ${esc(shop.shopName)}</title><style>
    body{font-family:Arial,sans-serif;max-width:740px;margin:24px auto;color:#111;padding:0 14px}
    h1{margin:0;font-size:24px;color:#4c1d95} .muted{color:#666;font-size:12px}
    .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #4c1d95;padding-bottom:12px;margin-bottom:14px}
    .badge{display:inline-block;background:#ede9fe;color:#5b21b6;font-weight:700;font-size:12px;padding:4px 10px;border-radius:6px}
    table{width:100%;border-collapse:collapse;margin-top:12px} th,td{padding:8px 6px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:13px;vertical-align:top}
    th{background:#f8fafc;color:#475569;font-size:12px;text-transform:uppercase} .r{text-align:right} .sub{color:#64748b;font-size:11px;margin-top:2px}
    .grand{margin-top:16px;text-align:right;font-size:20px;font-weight:800;color:#4c1d95}
    .foot{margin-top:28px;padding-top:12px;border-top:1px dashed #cbd5e1;font-size:11px;color:#64748b;text-align:center}
    @media print{body{margin:0}}
  </style></head><body>
    <div class="head">
      <div>
        <h1>${esc(shop.shopName || 'TileCraft Pro')}</h1>
        <div class="muted">${esc(shop.address)}${shop.whatsappNumber ? `<br/>WhatsApp / Phone: ${esc(shop.whatsappNumber)}` : ''}</div>
      </div>
      <div style="text-align:right">
        <div class="badge">CUSTOMER ESTIMATE / QUOTE</div>
        <div class="muted" style="margin-top:6px">Date: ${new Date().toLocaleDateString()}</div>
      </div>
    </div>
    ${customer?.name || customer?.phone ? `<div style="margin-bottom:10px;font-size:13px"><b>Prepared for:</b> ${esc(customer?.name || 'Customer')} ${customer?.phone ? `<span class="muted">(${esc(customer.phone)})</span>` : ''}</div>` : ''}
    <table>
      <thead><tr><th>#</th><th>Tile &amp; Area Details</th><th>Quantity</th><th class="r">Rate</th><th class="r">Estimate</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="grand">Estimated Total: ${money(total)}</div>
    <div class="foot">This is an estimate valid for 7 days. Final shade/batch availability and delivery charges will be confirmed at the showroom.</div>
    <script>window.onload=function(){setTimeout(function(){window.print()},300)}</script>
  </body></html>`);
  w.document.close();
}
