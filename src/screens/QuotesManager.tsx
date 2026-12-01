import React, { useCallback, useEffect, useState } from 'react';
import { MessageCircle, Phone, Trash2, QrCode, Save } from 'lucide-react';
import { useTileContext } from '../context/TileContext';
import { QuoteRecord, ShopSettings } from '../tileModuleTypes';
import { printProductQrLabels } from '../utils/qrPrint';
import { authHeaders } from '../utils/authFetch';

import { API_URL } from '../utils/api';
const inputCls = 'w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 bg-white focus:border-sky-500 outline-none font-medium text-sm shadow-sm';
const labelCls = 'block text-xs font-bold text-slate-600 mb-1';

const STATUS_STYLE: Record<string, string> = {
  NEW: 'bg-sky-100 text-sky-700',
  CONTACTED: 'bg-amber-100 text-amber-700',
  CONVERTED: 'bg-emerald-100 text-emerald-700',
  LOST: 'bg-slate-200 text-slate-600',
};

export default function QuotesManager() {
  const { settings, saveSettings, products } = useTileContext();
  const [form, setForm] = useState<ShopSettings>(settings);
  const [saved, setSaved] = useState(false);
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);

  useEffect(() => { setForm(settings); }, [settings]);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_URL}/quotes`, { headers: authHeaders() });
      if (r.ok) setQuotes(await r.json());
    } catch (e) { console.error(e); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (id: string, status: QuoteRecord['status']) => {
    await fetch(`${API_URL}/quotes/${id}`, { method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ status }) });
    load();
  };
  const remove = async (id: string) => {
    if (!confirm('Delete this quote?')) return;
    await fetch(`${API_URL}/quotes/${id}`, { method: 'DELETE', headers: authHeaders() });
    load();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSettings(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const newCount = quotes.filter(q => q.status === 'NEW').length;

  return (
    <div className="space-y-6">
      {/* Shop settings */}
      <form onSubmit={submit} className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 p-5 shadow-lg space-y-4">
        <h3 className="font-bold text-slate-800">Shop Settings</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className={labelCls}>Shop Name</label><input value={form.shopName} onChange={e => setForm({ ...form, shopName: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>WhatsApp Number (with country code)</label><input value={form.whatsappNumber} onChange={e => setForm({ ...form, whatsappNumber: e.target.value })} className={inputCls} placeholder="923001234567" /></div>
          <div><label className={labelCls}>Default Wastage %</label><input type="number" min="0" max="30" value={form.defaultWastage} onChange={e => setForm({ ...form, defaultWastage: e.target.value })} className={inputCls} /></div>
          <div><label className={labelCls}>Public Website URL (for QR codes)</label><input value={form.publicUrl} onChange={e => setForm({ ...form, publicUrl: e.target.value })} className={inputCls} placeholder="https://yourshop.com or http://192.168.1.105:4000" /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Address</label><input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className={inputCls} /></div>
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-500 text-white font-bold text-sm flex items-center gap-2 active:scale-95"><Save size={16} /> Save Settings</button>
          <button type="button" onClick={() => printProductQrLabels(products, form.shopName, form.publicUrl, settings.storeSlug)} disabled={products.length === 0} className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-sm flex items-center gap-2 hover:bg-slate-50 disabled:opacity-50">
            <QrCode size={16} /> Print QR Labels (all tiles)
          </button>
          {saved && <span className="text-sm font-bold text-emerald-600">Saved ✔</span>}
        </div>
        <p className="text-xs text-slate-500 font-medium">QR codes open the calculator for that tile. Phones can only scan a reachable address — use your network IP or live website URL, not <code>localhost</code>.</p>
      </form>

      {/* Quotes inbox */}
      <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 p-5 shadow-lg">
        <h3 className="font-bold text-slate-800 mb-4">Customer Quote Requests {newCount > 0 && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-sky-500 text-white">{newCount} new</span>}</h3>
        {quotes.length === 0 ? (
          <p className="text-sm text-slate-500 italic">No quote requests yet.</p>
        ) : (
          <div className="space-y-3">
            {quotes.map(q => (
              <div key={q.id} className="bg-white/80 rounded-2xl p-4 border border-white shadow-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[160px]">
                    <p className="font-bold text-slate-800">{q.customerName}</p>
                    <p className="text-xs text-slate-500 font-semibold flex items-center gap-1"><Phone size={12} />{q.customerPhone} · {new Date(q.createdAt).toLocaleString()}</p>
                  </div>
                  <p className="font-extrabold text-slate-800">PKR {Math.round(q.total).toLocaleString()}</p>
                  <select value={q.status} onChange={e => setStatus(q.id, e.target.value as QuoteRecord['status'])} className={`text-xs font-bold rounded-full px-3 py-1.5 outline-none cursor-pointer ${STATUS_STYLE[q.status]}`}>
                    <option value="NEW">New</option><option value="CONTACTED">Contacted</option><option value="CONVERTED">Converted</option><option value="LOST">Lost</option>
                  </select>
                  <a href={`https://wa.me/${q.customerPhone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="p-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded-xl" title="Chat on WhatsApp"><MessageCircle size={18} /></a>
                  <button onClick={() => remove(q.id)} className="p-2 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-xl" title="Delete"><Trash2 size={18} /></button>
                </div>
                <ul className="mt-2 text-sm text-slate-600 list-disc pl-5">
                  {q.items.map((it, i) => <li key={i}>{it.name} — {it.qty} (PKR {Math.round(it.price).toLocaleString()})</li>)}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
