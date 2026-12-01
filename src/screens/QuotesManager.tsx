import React, { useCallback, useEffect, useState } from 'react';
import { MessageCircle, Phone, Trash2, QrCode, Save, Image as ImageIcon, Edit2, PlusCircle, Check, X } from 'lucide-react';
import { useTileContext } from '../context/TileContext';
import { QuoteRecord, ShopSettings } from '../tileModuleTypes';
import { printProductQrLabels } from '../utils/qrPrint';
import { authHeaders } from '../utils/authFetch';
import { API_URL } from '../utils/api';
import { resolveMediaUrl, uploadImageFile } from '../utils/media';
import { uiConfirm, uiToast } from '../utils/ui';

const inputCls = 'w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 bg-white focus:border-sky-500 outline-none font-medium text-sm shadow-sm';
const labelCls = 'block text-xs font-bold text-slate-600 mb-1';

const STATUS_STYLE: Record<string, string> = {
  NEW: 'bg-sky-100 text-sky-700',
  CONTACTED: 'bg-amber-100 text-amber-700',
  CONVERTED: 'bg-emerald-100 text-emerald-700',
  LOST: 'bg-slate-200 text-slate-600',
};

export default function QuotesManager() {
  const { settings, saveSettings, products, banners, addBanner, updateBanner, deleteBanner } = useTileContext();
  const [form, setForm] = useState<ShopSettings>(settings);
  const [saved, setSaved] = useState(false);
  const [quotes, setQuotes] = useState<QuoteRecord[]>([]);

  // Hero Banner state (moved here from Manage Catalog)
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');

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
    if (!(await uiConfirm({ title: 'Delete Quote', message: 'Are you sure you want to delete this customer quote?', confirmText: 'Delete' }))) return;
    await fetch(`${API_URL}/quotes/${id}`, { method: 'DELETE', headers: authHeaders() });
    load();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSettings(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleBannerImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const url = await uploadImageFile(file);
        setBannerImage(url);
      } catch (err: any) {
        uiToast(err.message || 'Banner upload failed', 'error');
      }
    }
  };

  const startEditingBanner = (bId: string) => {
    const b = banners.find(ban => ban.id === bId);
    if (!b) return;
    setEditingBannerId(b.id);
    setBannerTitle(b.title);
    setBannerSubtitle(b.subtitle);
    setBannerImage(b.image);
  };

  const cancelEditingBanner = () => {
    setEditingBannerId(null);
    setBannerTitle('');
    setBannerSubtitle('');
    setBannerImage('');
  };

  const handleAddBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle || !bannerSubtitle || !bannerImage) return;
    const bannerData = {
      title: bannerTitle,
      subtitle: bannerSubtitle,
      image: bannerImage,
      bgColor: 'from-fuchsia-600 to-pink-600',
    };
    if (editingBannerId) {
      updateBanner(editingBannerId, bannerData);
      setBannerMsg('Banner updated ✔');
    } else {
      addBanner(bannerData);
      setBannerMsg('Banner added ✔');
    }
    cancelEditingBanner();
    setTimeout(() => setBannerMsg(''), 3000);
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
          <div><label className={labelCls}>Public Website URL (for QR codes)</label><input value={form.publicUrl} onChange={e => setForm({ ...form, publicUrl: e.target.value })} className={inputCls} placeholder="https://tilecraft.deziner4you.com" /></div>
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

      {/* Storefront Hero Banners */}
      <div className="bg-white/60 backdrop-blur-xl rounded-3xl p-5 shadow-lg border border-white/60 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-slate-800 flex items-center gap-2">
            <ImageIcon size={20} className="text-fuchsia-500" /> Storefront Hero Banners
          </h3>
          {bannerMsg && <span className="text-xs font-bold text-emerald-600">{bannerMsg}</span>}
        </div>

        <form onSubmit={handleAddBanner} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className={labelCls}>Title</label><input type="text" value={bannerTitle} onChange={e => setBannerTitle(e.target.value)} required className={inputCls} placeholder="e.g. Summer Sale" /></div>
            <div><label className={labelCls}>Subtitle</label><input type="text" value={bannerSubtitle} onChange={e => setBannerSubtitle(e.target.value)} required className={inputCls} placeholder="e.g. Enjoy 20% off all floor tiles" /></div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {bannerImage ? (
              <div className="relative">
                <img src={resolveMediaUrl(bannerImage)} alt="Preview" className="h-16 w-36 object-cover rounded-xl border-2 border-fuchsia-200" />
                <button type="button" onClick={() => setBannerImage('')} className="absolute -top-2 -right-2 bg-rose-500 text-white rounded-full p-1 shadow-md hover:bg-rose-600"><X size={12} /></button>
              </div>
            ) : (
              <label className="flex items-center justify-center w-36 h-16 px-3 transition bg-white/70 border-2 border-slate-200 border-dashed rounded-xl cursor-pointer hover:border-fuchsia-400 hover:bg-fuchsia-50/50">
                <span className="flex items-center space-x-1.5 text-slate-500 font-bold text-xs"><ImageIcon size={16} className="text-fuchsia-400" /><span>Upload</span></span>
                <input type="file" className="hidden" accept="image/*" onChange={handleBannerImageChange} />
              </label>
            )}
            <button type="submit" disabled={!bannerTitle || !bannerSubtitle || !bannerImage} className="px-5 py-2.5 bg-gradient-to-r from-fuchsia-600 to-pink-600 disabled:from-slate-300 disabled:to-slate-400 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow active:scale-95">
              {editingBannerId ? <><Check size={16} /> Update Banner</> : <><PlusCircle size={16} /> Add Banner</>}
            </button>
            {editingBannerId && (
              <button type="button" onClick={cancelEditingBanner} className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm">Cancel</button>
            )}
          </div>
        </form>

        <div className="space-y-3">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Active Banners ({banners.length})</p>
          {banners.map((b) => (
            <div key={b.id} className="bg-white/80 p-3 rounded-2xl border border-white shadow-sm flex flex-col sm:flex-row gap-3 items-center">
              <img src={resolveMediaUrl(b.image)} alt={b.title} className="w-full sm:w-28 h-16 object-cover rounded-xl border border-white shrink-0" />
              <div className="flex-1 w-full text-center sm:text-left">
                <p className="font-bold text-slate-800 text-sm">{b.title}</p>
                <p className="text-xs text-slate-500">{b.subtitle}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => startEditingBanner(b.id)} className="p-2 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl"><Edit2 size={16} /></button>
                <button onClick={() => deleteBanner(b.id)} className="p-2 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-xl"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
          {banners.length === 0 && <p className="text-slate-500 text-sm italic">No banners active.</p>}
        </div>
      </div>
    </div>
  );
}
