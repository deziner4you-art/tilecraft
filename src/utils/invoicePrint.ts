import { Invoice, ShopSettings } from '../tileModuleTypes';
import { PRICING_UNIT_LABEL } from './estimate';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;
const METHOD_LABEL: Record<string, string> = { CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank Transfer' };

export const invoiceNumber = (n: number) => `INV-${String(n).padStart(5, '0')}`;

/** Opens a print-ready invoice (use the browser's "Save as PDF" to get a PDF). */
export function printInvoice(inv: Invoice, shop: ShopSettings) {
  const rows = (inv.items || []).map(it => {
    const unit = PRICING_UNIT_LABEL[it.pricingMode]?.short || '';
    const qty = it.pricingMode === 'PER_BOX'
      ? `${it.boxes} box${it.boxes === 1 ? '' : 'es'}${it.looseTiles ? ` + ${it.looseTiles} tile${it.looseTiles === 1 ? '' : 's'}` : ''}`
      : `${it.quantity} ${unit}`;
    return `<tr>
      <td>${esc(it.productName)}${it.batchLabel ? `<div class="sub">${esc(it.batchLabel)}</div>` : ''}</td>
      <td>${esc(qty)}</td>
      <td class="r">${money(it.unitPrice)}</td>
      <td class="r">${money(it.lineTotal)}</td>
    </tr>`;
  }).join('');

  const pays = (inv.payments || []).map(p =>
    `<tr><td>${esc(METHOD_LABEL[p.method] || p.method)} <span class="sub">${new Date(p.createdAt).toLocaleDateString()}</span></td><td class="r">${money(p.amount)}</td></tr>`
  ).join('');

  const w = window.open('', '_blank');
  if (!w) { alert('Please allow pop-ups to print the invoice.'); return; }
  w.document.write(`<!doctype html><html><head><title>${invoiceNumber(inv.invoiceNo)}</title><style>
    body{font-family:Arial,sans-serif;max-width:720px;margin:24px auto;color:#111;padding:0 12px}
    h1{margin:0;font-size:24px} .muted{color:#666;font-size:12px}
    .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:12px}
    table{width:100%;border-collapse:collapse;margin-top:8px} th,td{padding:6px 4px;border-bottom:1px solid #ddd;text-align:left;font-size:13px}
    th{background:#f5f5f5} .r{text-align:right} .sub{color:#777;font-size:11px}
    .tot td{border:none;padding:3px 4px} .grand td{font-size:16px;font-weight:700;border-top:2px solid #111}
    .void{color:#c00;font-weight:700;font-size:22px;border:3px solid #c00;display:inline-block;padding:2px 10px;transform:rotate(-6deg)}
    .foot{margin-top:28px;text-align:center;font-size:12px;color:#666}
    @media print{body{margin:0}}
  </style></head><body>
    <div class="head">
      <div><h1>${esc(shop.shopName)}</h1><div class="muted">${esc(shop.address)}${shop.whatsappNumber ? `<br/>Phone: ${esc(shop.whatsappNumber)}` : ''}</div></div>
      <div style="text-align:right"><b>${invoiceNumber(inv.invoiceNo)}</b><div class="muted">${new Date(inv.createdAt).toLocaleString()}</div>
      ${inv.status === 'VOID' ? '<div class="void">VOID</div>' : ''}</div>
    </div>
    <div><b>Customer:</b> ${esc(inv.customerName || 'Walk-in')} ${inv.customerPhone ? `<span class="muted">(${esc(inv.customerPhone)})</span>` : ''}</div>
    <table><thead><tr><th>Item</th><th>Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="tot" style="width:55%;margin-left:auto">
      <tr><td>Subtotal</td><td class="r">${money(inv.subtotal)}</td></tr>
      ${inv.discount > 0 ? `<tr><td>Discount</td><td class="r">- ${money(inv.discount)}</td></tr>` : ''}
      <tr class="grand"><td>Total</td><td class="r">${money(inv.total)}</td></tr>
      <tr><td>Paid</td><td class="r">${money(inv.paidAmount)}</td></tr>
      <tr><td><b>Balance Due</b></td><td class="r"><b>${money(inv.balanceDue)}</b></td></tr>
    </table>
    ${pays ? `<div style="margin-top:14px"><b>Payments</b><table>${pays}</table></div>` : ''}
    ${inv.note ? `<p class="muted">Note: ${esc(inv.note)}</p>` : ''}
    <div class="foot">Thank you for your business! Tiles once cut or opened cannot be returned. Please check shade/batch before leaving.</div>
    <script>window.onload=function(){setTimeout(function(){window.print()},300)}</script>
  </body></html>`);
  w.document.close();
}
