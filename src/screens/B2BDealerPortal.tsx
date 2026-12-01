import React, { useCallback, useEffect, useState } from 'react';
import { Store, ShoppingBag, Send, Package } from 'lucide-react';
import { B2BOrder, B2BProduct } from '../tileModuleTypes';
import { authHeaders } from '../utils/authFetch';
import { PRICING_UNIT_LABEL } from '../utils/estimate';
import { resolveMediaUrl } from '../utils/media';

import { API_URL } from '../utils/api';
const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

const ORDER_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-700',
  APPROVED: 'bg-sky-100 text-sky-700',
  DISPATCHED: 'bg-emerald-100 text-emerald-700',
  REJECTED: 'bg-rose-100 text-rose-700',
};

export default function B2BDealerPortal() {
  const [catalog, setCatalog] = useState<B2BProduct[]>([]);
  const [orders, setOrders] = useState<B2BOrder[]>([]);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const flash = (ok: boolean, text: string) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 4000); };

  const load = useCallback(async () => {
    try {
      const [cRes, oRes] = await Promise.all([
        fetch(`${API_URL}/b2b/catalog`, { headers: authHeaders() }),
        fetch(`${API_URL}/b2b/orders`, { headers: authHeaders() }),
      ]);
      if (cRes.ok) setCatalog(await cRes.json());
      if (oRes.ok) setOrders(await oRes.json());
    } catch (e: any) { flash(false, e.message); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const selectedItems = catalog
    .filter((p) => (qtyMap[p.id] || 0) > 0)
    .map((p) => ({
      productId: p.id,
      name: p.name,
      qty: qtyMap[p.id],
      rate: p.dealerRate,
      unit: PRICING_UNIT_LABEL[p.pricingMode || 'PER_BOX'].plural,
    }));

  const orderTotal = selectedItems.reduce((s, it) => s + it.qty * it.rate, 0);

  const submitOrder = async () => {
    if (selectedItems.length === 0) return;
    try {
      const r = await fetch(`${API_URL}/b2b/orders`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ items: selectedItems, note }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Failed');
      setQtyMap({}); setNote('');
      flash(true, 'Bulk wholesale order submitted! Wholesaler will confirm shortly.');
      load();
    } catch (err: any) { flash(false, err.message); }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className={`p-3 rounded-xl text-center font-bold text-sm border ${msg.ok ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-rose-100 text-rose-700 border-rose-200'}`}>
          {msg.text}
        </div>
      )}

      <div className="bg-gradient-to-r from-amber-500 to-orange-500 rounded-3xl p-5 text-white shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2"><Store size={22} /> B2B Wholesale Dealer Portal</h2>
          <p className="text-xs font-semibold text-white/90 mt-0.5">Live godown stock &amp; dealer wholesale rates</p>
        </div>
        {selectedItems.length > 0 && (
          <div className="flex items-center gap-3 bg-white/20 backdrop-blur-md rounded-2xl px-4 py-2">
            <span className="font-extrabold text-sm">{selectedItems.length} tile(s) · {money(orderTotal)}</span>
            <button onClick={submitOrder} className="px-4 py-2 rounded-xl bg-white text-orange-600 font-bold text-xs flex items-center gap-1.5 shadow active:scale-95">
              <Send size={14} /> Place Bulk Order
            </button>
          </div>
        )}
      </div>

      {selectedItems.length > 0 && (
        <div className="bg-white/70 rounded-2xl p-4 border border-white/60 flex flex-wrap items-center gap-3">
          <input value={note} onChange={e => setNote(e.target.value)} placeholder="Delivery / transport note (e.g. Send via Shahzad Goods)…" className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border-2 border-slate-200 bg-white text-sm font-medium outline-none focus:border-amber-500" />
          <button onClick={submitOrder} className="px-5 py-2.5 rounded-xl bg-amber-500 text-white font-bold text-sm flex items-center gap-2 shadow active:scale-95">
            <ShoppingBag size={16} /> Submit Order ({money(orderTotal)})
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {catalog.map((p) => {
          const unit = PRICING_UNIT_LABEL[p.pricingMode || 'PER_BOX'].short;
          return (
            <div key={p.id} className="bg-white/70 backdrop-blur-xl rounded-3xl p-4 border border-white/60 shadow-sm flex flex-col gap-3">
              <div className="flex gap-3 items-center">
                {p.imageUrl ? (
                  <img src={resolveMediaUrl(p.imageUrl)} alt={p.name} className="w-16 h-16 rounded-2xl object-cover border border-white shadow-sm shrink-0" />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-slate-200 flex items-center justify-center text-slate-400 shrink-0"><Package size={22} /></div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-800 truncate">{p.name}</p>
                  <p className="text-xs text-slate-500 font-semibold">{p.tileType}{p.originCountry ? ` · ${p.originCountry}` : ''}</p>
                  <p className="text-xs font-extrabold text-emerald-700 mt-0.5">
                    Wholesale: {money(p.dealerRate)}/{unit}
                    {p.wholesalePrice > 0 && p.wholesalePrice < p.boxPrice && (
                      <span className="ml-1.5 text-slate-400 line-through font-normal">{money(p.boxPrice)}</span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${p.availableBoxes > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                  {p.availableBoxes > 0 ? `${p.availableBoxes} ${unit} in godown` : (p.tileType === 'CUSTOMIZED' ? 'Made to order' : 'Out of stock')}
                </span>
                <input
                  type="number"
                  min={0}
                  value={qtyMap[p.id] || ''}
                  onChange={e => setQtyMap({ ...qtyMap, [p.id]: Math.max(0, Number(e.target.value) || 0) })}
                  placeholder={`Order ${unit}`}
                  className="w-28 px-3 py-1.5 rounded-xl border-2 border-slate-200 bg-white text-sm font-bold text-right outline-none focus:border-amber-500"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Dealer's own order history */}
      <div className="bg-white/60 backdrop-blur-xl rounded-3xl p-5 border border-white/60 shadow-lg space-y-3">
        <h3 className="font-bold text-slate-800">My Bulk Orders ({orders.length})</h3>
        {orders.length === 0 ? (
          <p className="text-sm text-slate-500 italic">No orders placed yet.</p>
        ) : orders.map((o) => (
          <div key={o.id} className="bg-white/80 rounded-2xl p-3.5 border border-white flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <p className="font-bold text-slate-800 text-sm">{new Date(o.createdAt).toLocaleString()} · {o.items.length} item(s)</p>
              <p className="text-xs text-slate-500">{o.items.map(i => `${i.name} (${i.qty} ${i.unit})`).join(', ')}</p>
            </div>
            <span className="font-extrabold text-slate-800">{money(o.total)}</span>
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${ORDER_STYLE[o.status]}`}>{o.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
