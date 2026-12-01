import React, { useEffect, useMemo, useState } from 'react';
import { Search, Trash2, Printer, Plus, CheckCircle2, Receipt, Package } from 'lucide-react';
import { useTileContext } from '../context/TileContext';
import { InventoryRow, Invoice, Party, Product, ProductBatch, TileType } from '../tileModuleTypes';
import { PRICING_UNIT_LABEL, STOCK_BADGE } from '../utils/estimate';
import { printInvoice, invoiceNumber } from '../utils/invoicePrint';
import { authHeaders } from '../utils/authFetch';
import { API_URL } from '../utils/api';
import { resolveMediaUrl } from '../utils/media';

const inputCls = 'w-full px-3 py-2 rounded-xl border-2 border-slate-200 bg-white focus:border-violet-500 outline-none font-medium text-sm shadow-sm';
const labelCls = 'block text-[11px] font-bold text-slate-500 mb-1';
const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

interface Line {
  key: string;
  product: Product;
  batches: ProductBatch[];
  batchId: string; // '' = made to order (customized only)
  boxes: string;
  looseTiles: string;
  quantity: string;
  unitPrice: string;
  specs: string;
}

const free = (b: ProductBatch) => b.boxesAvailable - b.reservedBoxes;

function lineQty(l: Line) {
  const boxMode = (l.product.pricingMode || 'PER_BOX') === 'PER_BOX';
  if (boxMode) {
    const tpb = Math.max(1, l.product.tilesPerBox || 1);
    return (Number(l.boxes) || 0) + (Number(l.looseTiles) || 0) / tpb;
  }
  return Number(l.quantity) || 0;
}
const lineTotal = (l: Line) => Math.round(lineQty(l) * (Number(l.unitPrice) || 0));

export default function POSTerminal() {
  const { settings, refreshProducts } = useTileContext();
  const [posProducts, setPosProducts] = useState<Product[]>([]);
  const [stockMap, setStockMap] = useState<Record<string, InventoryRow>>({});
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TileType>('ALL');
  const [lines, setLines] = useState<Line[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [partyId, setPartyId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discount, setDiscount] = useState('');
  const [cash, setCash] = useState('');
  const [card, setCard] = useState('');
  const [bank, setBank] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Invoice | null>(null);

  useEffect(() => {
    const hdrs = authHeaders();
    fetch(`${API_URL}/products`, { headers: hdrs }).then(r => r.ok ? r.json() : []).then(setPosProducts).catch(() => {});
    fetch(`${API_URL}/inventory`, { headers: hdrs }).then(r => r.ok ? r.json() : []).then((rows: InventoryRow[]) => {
      if (Array.isArray(rows)) setStockMap(Object.fromEntries(rows.map(r => [r.id, r])));
    }).catch(() => {});
    fetch(`${API_URL}/parties?type=CUSTOMER`, { headers: hdrs }).then(r => r.ok ? r.json() : []).then(setCustomers).catch(() => {});
  }, [done]);

  const handleSelectCustomer = (id: string) => {
    setPartyId(id);
    const c = customers.find(x => x.id === id);
    if (c) { setCustomerName(c.name); setCustomerPhone(c.phone || ''); }
  };

  const categories = useMemo(() => {
    const base = ['Bathroom', 'Bedroom', 'Kitchen', 'Floor'];
    const extras = posProducts.map(p => p.category).filter((c): c is string => Boolean(c) && !base.includes(c));
    return ['ALL', ...base, ...Array.from(new Set(extras))];
  }, [posProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posProducts.filter(p => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (typeFilter !== 'ALL' && (p.tileType || 'BOXED') !== typeFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.brandName || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [posProducts, search, categoryFilter, typeFilter]);

  const addProduct = async (p: Product) => {
    setError('');
    let batches: ProductBatch[] = [];
    try {
      const r = await fetch(`${API_URL}/products/${p.id}/batches`, { headers: authHeaders() });
      if (r.ok) batches = (await r.json()).filter((b: ProductBatch) => free(b) > 0 || b.looseTiles > 0);
    } catch { setError('Could not load stock batches'); }
    const best = [...batches].sort((a, b) => free(b) - free(a))[0];
    if (!best && p.tileType !== 'CUSTOMIZED') {
      setError(`${p.name} has no stock. Receive stock first (Inventory → Stock In).`);
      return;
    }
    setLines(ls => [...ls, {
      key: `${p.id}-${Date.now()}-${Math.random()}`, product: p, batches,
      batchId: best ? best.id : '', boxes: '1', looseTiles: '', quantity: '', unitPrice: String(p.boxPrice), specs: '',
    }]);
  };

  const patch = (key: string, d: Partial<Line>) => setLines(ls => ls.map(l => (l.key === key ? { ...l, ...d } : l)));
  const remove = (key: string) => setLines(ls => ls.filter(l => l.key !== key));

  const subtotal = lines.reduce((s, l) => s + lineTotal(l), 0);
  const disc = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const total = subtotal - disc;
  const paid = (Number(cash) || 0) + (Number(card) || 0) + (Number(bank) || 0);
  const balance = total - paid;

  const reset = () => {
    setLines([]); setPartyId(''); setCustomerName(''); setCustomerPhone(''); setDiscount(''); setCash(''); setCard(''); setBank(''); setNote(''); setError('');
  };

  const checkout = async () => {
    setError('');
    if (lines.length === 0) return setError('Add at least one item.');
    if (paid > total) return setError('Payment is more than the total.');
    if (balance > 0 && !customerName.trim()) return setError('Enter the customer name to sell on credit (udhaar).');
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/invoices`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          customerName, customerPhone, partyId: partyId || undefined, discount: disc, note,
          items: lines.map(l => ({
            productId: l.product.id, batchId: l.batchId || undefined,
            boxes: Number(l.boxes) || 0, looseTiles: Number(l.looseTiles) || 0, quantity: Number(l.quantity) || 0,
            unitPrice: Number(l.unitPrice) || 0, specs: l.specs,
          })),
          payments: [
            { method: 'CASH', amount: Number(cash) || 0 },
            { method: 'CARD', amount: Number(card) || 0 },
            { method: 'BANK_TRANSFER', amount: Number(bank) || 0 },
          ].filter(p => p.amount > 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Checkout failed');
      setDone(data);
      reset();
      refreshProducts();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="max-w-md mx-auto bg-white/70 backdrop-blur-xl rounded-3xl border border-white/60 p-8 shadow-xl text-center space-y-4 mt-6">
        <CheckCircle2 className="mx-auto text-emerald-500" size={56} />
        <h2 className="text-2xl font-extrabold text-slate-800">Sale Complete</h2>
        <p className="font-bold text-slate-600">{invoiceNumber(done.invoiceNo)} · {money(done.total)}</p>
        {done.balanceDue > 0 && <p className="text-sm font-bold text-amber-600">Balance due (udhaar): {money(done.balanceDue)}</p>}
        {(done.jobOrders?.length || 0) > 0 && <p className="text-sm font-bold text-sky-600">{done.jobOrders!.length} custom job order(s) created.</p>}
        <div className="flex gap-3">
          <button onClick={() => printInvoice(done, settings)} className="flex-1 py-3 rounded-xl bg-violet-600 text-white font-bold flex items-center justify-center gap-2 active:scale-95"><Printer size={18} /> Print Invoice</button>
          <button onClick={() => setDone(null)} className="flex-1 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold active:scale-95">New Sale</button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Visual Product Catalog + Active Order Lines */}
      <div className="lg:col-span-8 space-y-5">
        {/* Search & Category / Type Filters */}
        <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tile by name, SKU or brand…" className={`${inputCls} pl-10`} />
            </div>
            <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as 'ALL' | TileType)} className="px-3 py-2 rounded-xl border-2 border-slate-200 bg-white text-sm font-bold text-slate-700 outline-none focus:border-violet-500 cursor-pointer">
              <option value="ALL">All Types</option>
              <option value="BOXED">Boxed</option>
              <option value="IMPORTED">Imported</option>
              <option value="CUSTOMIZED">Customized</option>
            </select>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  categoryFilter === cat
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'bg-white/80 text-slate-600 hover:bg-white border border-slate-200/80'
                }`}
              >
                {cat === 'ALL' ? `All Categories (${posProducts.length})` : cat}
              </button>
            ))}
          </div>

          {/* Visual Product Grid */}
          {filteredProducts.length === 0 ? (
            <p className="text-sm text-slate-500 italic py-4 text-center">No matching tiles found. Add tiles in “Manage Catalog” first.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[340px] overflow-y-auto pr-1 pt-1">
              {filteredProducts.map(p => {
                const inv = stockMap[p.id];
                const unitShort = PRICING_UNIT_LABEL[p.pricingMode || 'PER_BOX'].short;
                const status = inv?.status;
                const badge = status ? STOCK_BADGE[status] : null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProduct(p)}
                    className="text-left bg-white/90 hover:bg-white rounded-2xl p-2.5 border border-slate-200/80 hover:border-violet-400 shadow-sm hover:shadow-md transition-all flex flex-col gap-2 group active:scale-[0.98]"
                  >
                    <div className="relative h-24 w-full rounded-xl overflow-hidden bg-slate-100 border border-white">
                      {p.imageUrl ? (
                        <img src={resolveMediaUrl(p.imageUrl)} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300"><Package size={28} /></div>
                      )}
                      {p.category && (
                        <span className="absolute top-1.5 left-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-sm">
                          {p.category}
                        </span>
                      )}
                      <span className="absolute bottom-1.5 right-1.5 w-7 h-7 rounded-full bg-violet-600 text-white flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                        <Plus size={15} />
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-slate-800 text-xs leading-tight line-clamp-1">{p.name}</p>
                      <div className="flex items-center justify-between gap-1 mt-1">
                        <span className="text-xs font-extrabold text-emerald-700">{money(p.boxPrice)}/{unitShort}</span>
                        {inv ? (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${badge?.cls || 'bg-slate-100 text-slate-600'}`}>
                            {inv.tileType === 'CUSTOMIZED' && inv.totalBoxes <= 0 ? 'Custom' : `${inv.availableBoxes} ${unitShort}`}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400">{p.tileType || 'BOXED'}</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Order / Bill Items */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-extrabold text-slate-800 text-sm flex items-center gap-2">
              <Receipt size={16} className="text-violet-600" /> Current Order Items ({lines.length})
            </h3>
            {lines.length > 0 && (
              <button type="button" onClick={() => setLines([])} className="text-xs font-bold text-rose-500 hover:underline">Clear all</button>
            )}
          </div>

          {lines.length === 0 ? (
            <div className="bg-white/40 rounded-3xl border border-white/50 p-6 text-center text-slate-500">
              <p className="font-bold text-sm">Click any tile card above to add it to this bill.</p>
            </div>
          ) : lines.map(l => {
            const mode = l.product.pricingMode || 'PER_BOX';
            const boxMode = mode === 'PER_BOX';
            const batch = l.batches.find(b => b.id === l.batchId);
            const madeToOrder = !l.batchId;
            return (
              <div key={l.key} className="bg-white/75 backdrop-blur-xl rounded-3xl border border-white/60 p-4 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {l.product.imageUrl && (
                      <img src={resolveMediaUrl(l.product.imageUrl)} alt="" className="w-11 h-11 rounded-xl object-cover border border-white shadow-sm shrink-0" />
                    )}
                    <div>
                      <p className="font-extrabold text-slate-800 leading-tight">{l.product.name}</p>
                      <p className="text-xs font-semibold text-slate-500">{l.product.tileType || 'BOXED'}{l.product.originCountry ? ` · ${l.product.originCountry}` : ''}{boxMode ? ` · ${l.product.tilesPerBox} tiles/box` : ''}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-extrabold text-slate-800">{money(lineTotal(l))}</span>
                    <button onClick={() => remove(l.key)} className="p-2 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-xl"><Trash2 size={16} /></button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="col-span-2">
                    <label className={labelCls}>Batch / Shade (stock)</label>
                    <select value={l.batchId} onChange={e => patch(l.key, { batchId: e.target.value })} className={inputCls}>
                      {l.product.tileType === 'CUSTOMIZED' && <option value="">Made to order (no stock)</option>}
                      {l.batches.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.batchCode || 'Batch'}{b.shadeNo ? ` · Shade ${b.shadeNo}` : ''} · {b.warehouseName || ''} · {free(b)} {boxMode ? 'boxes' : 'units'}{b.looseTiles ? ` + ${b.looseTiles} loose` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  {boxMode ? (
                    <>
                      <div><label className={labelCls}>Boxes</label><input type="number" min="0" value={l.boxes} onChange={e => patch(l.key, { boxes: e.target.value })} className={inputCls} /></div>
                      <div><label className={labelCls}>Loose tiles</label><input type="number" min="0" value={l.looseTiles} onChange={e => patch(l.key, { looseTiles: e.target.value })} className={inputCls} /></div>
                    </>
                  ) : (
                    <div className="col-span-2"><label className={labelCls}>Quantity ({PRICING_UNIT_LABEL[mode].plural})</label><input type="number" min="0" step="any" value={l.quantity} onChange={e => patch(l.key, { quantity: e.target.value })} className={inputCls} /></div>
                  )}
                  <div className={boxMode ? 'col-span-2 sm:col-span-4' : 'col-span-2'}>
                    <label className={labelCls}>Rate per {PRICING_UNIT_LABEL[mode].singular} (PKR) — editable for discounts</label>
                    <input type="number" min="0" step="any" value={l.unitPrice} onChange={e => patch(l.key, { unitPrice: e.target.value })} className={inputCls} />
                  </div>
                </div>
                {madeToOrder && l.product.tileType === 'CUSTOMIZED' && (
                  <div>
                    <label className={labelCls}>Custom order details (size, design, notes) — a job order will be created{l.product.leadTimeDays ? ` · ready in ~${l.product.leadTimeDays} days` : ''}</label>
                    <input value={l.specs} onChange={e => patch(l.key, { specs: e.target.value })} className={inputCls} placeholder="e.g. 4 inch border strips, matte finish" />
                  </div>
                )}
                {batch && (boxMode
                  ? (Number(l.boxes) || 0) * Math.max(1, l.product.tilesPerBox || 1) + (Number(l.looseTiles) || 0) > free(batch) * Math.max(1, l.product.tilesPerBox || 1) + batch.looseTiles
                  : (Number(l.quantity) || 0) > free(batch)) && (
                  <p className="text-xs font-bold text-rose-600">Not enough stock in this batch.</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: customer + payment */}
      <div className="lg:col-span-4 bg-white/70 backdrop-blur-xl rounded-3xl border border-white/60 p-5 shadow-xl space-y-4 lg:sticky lg:top-24">
        <h3 className="font-extrabold text-slate-800">Checkout</h3>
        {customers.length > 0 && (
          <div>
            <label className={labelCls}>Link Customer Account (auto-updates Udhaar ledger)</label>
            <select value={partyId} onChange={e => handleSelectCustomer(e.target.value)} className={inputCls}>
              <option value="">Walk-in / One-time customer</option>
              {customers.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.phone ? ` (${c.phone})` : ''}{c.currentBalance > 0 ? ` · Bal ${money(c.currentBalance)}` : ''}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>Customer name</label><input value={customerName} onChange={e => setCustomerName(e.target.value)} className={inputCls} placeholder="Walk-in" /></div>
          <div><label className={labelCls}>Phone</label><input value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} className={inputCls} /></div>
        </div>

        <div className="space-y-1.5 text-sm border-t border-slate-200 pt-3">
          <div className="flex justify-between font-semibold text-slate-600"><span>Subtotal</span><span>{money(subtotal)}</span></div>
          <div className="flex justify-between items-center font-semibold text-slate-600">
            <span>Discount</span>
            <input type="number" min="0" value={discount} onChange={e => setDiscount(e.target.value)} className="w-28 px-3 py-1.5 rounded-lg border-2 border-slate-200 text-right text-sm font-bold outline-none focus:border-violet-500" placeholder="0" />
          </div>
          <div className="flex justify-between text-lg font-extrabold text-slate-800 border-t border-slate-200 pt-2"><span>Total</span><span>{money(total)}</span></div>
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-3">
          <div className="flex justify-between items-center">
            <p className="text-xs font-extrabold text-slate-600 uppercase tracking-wider">Payment received</p>
            <button type="button" onClick={() => { setCash(String(total)); setCard(''); setBank(''); }} className="text-[11px] font-bold text-violet-600 hover:underline">Full cash</button>
          </div>
          {([['Cash', cash, setCash], ['Card', card, setCard], ['Bank transfer', bank, setBank]] as const).map(([label, val, set]) => (
            <div key={label} className="flex items-center gap-2">
              <span className="w-28 text-sm font-semibold text-slate-600">{label}</span>
              <input type="number" min="0" value={val} onChange={e => set(e.target.value)} className={inputCls} placeholder="0" />
            </div>
          ))}
          <div className={`flex justify-between text-sm font-extrabold rounded-xl px-3 py-2 ${balance > 0 ? 'bg-amber-100 text-amber-700' : balance < 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
            <span>{balance > 0 ? 'Balance (udhaar)' : balance < 0 ? 'Overpaid' : 'Fully paid'}</span>
            <span>{money(Math.abs(balance))}</span>
          </div>
        </div>

        <div><label className={labelCls}>Note</label><input value={note} onChange={e => setNote(e.target.value)} className={inputCls} placeholder="Optional" /></div>
        {error && <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl p-2">{error}</p>}
        <button onClick={checkout} disabled={busy || lines.length === 0} className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-bold shadow-lg disabled:from-slate-300 disabled:to-slate-400 disabled:shadow-none active:scale-95">
          {busy ? 'Processing…' : `Complete Sale · ${money(total)}`}
        </button>
      </div>
    </div>
  );
}
