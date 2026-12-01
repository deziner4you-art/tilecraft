import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, Trash2, ExternalLink, ShieldAlert, CheckCircle2, CalendarPlus, TrendingUp, Package } from 'lucide-react';
import { PlanTier, StoreSummary } from '../tileModuleTypes';
import { API_URL } from '../utils/api';
import { authHeaders } from '../utils/authFetch';
import { uiConfirm } from '../utils/ui';

const inputCls = 'w-full px-3 py-2 rounded-xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium text-sm shadow-sm';
const labelCls = 'block text-[11px] font-bold text-slate-500 mb-1';
const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

const PLAN_STYLE: Record<PlanTier, string> = {
  STARTER: 'bg-slate-100 text-slate-700',
  PRO: 'bg-indigo-100 text-indigo-700',
  ENTERPRISE: 'bg-purple-100 text-purple-700',
};

export default function SuperAdminPanel() {
  const [stores, setStores] = useState<StoreSummary[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '', slug: '', planTier: 'PRO' as PlanTier,
    ownerName: '', ownerPhone: '', username: '', password: '', trialDays: '30',
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const flash = (ok: boolean, text: string) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 4000); };

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_URL}/super/stores`, { headers: authHeaders() });
      if (r.ok) setStores(await r.json());
    } catch (e: any) { flash(false, e.message); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const createStore = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await fetch(`${API_URL}/super/stores`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ...form, trialDays: Number(form.trialDays) || 0 }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Failed');
      setForm({ name: '', slug: '', planTier: 'PRO', ownerName: '', ownerPhone: '', username: '', password: '', trialDays: '30' });
      setShowAdd(false);
      flash(true, `Shop created! Storefront: /?store=${d.slug}`);
      load();
    } catch (err: any) { flash(false, err.message); }
  };

  const updateStore = async (id: string, patch: Partial<{ planTier: PlanTier; isActive: boolean; expiresAt: string | null }>) => {
    try {
      const r = await fetch(`${API_URL}/super/stores/${id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Failed');
      flash(true, 'Store updated ✔');
      load();
    } catch (err: any) { flash(false, err.message); }
  };

  const extendDays = (s: StoreSummary, days: number) => {
    const base = s.expiresAt && new Date(s.expiresAt) > new Date() ? new Date(s.expiresAt) : new Date();
    base.setDate(base.getDate() + days);
    updateStore(s.id, { expiresAt: base.toISOString(), isActive: true });
  };

  const deleteStore = async (s: StoreSummary) => {
    if (!(await uiConfirm({ title: `Delete "${s.name}"`, message: `Permanently delete "${s.name}" and ALL its products, invoices, and users? This cannot be undone.`, confirmText: 'Delete Shop' }))) return;
    try {
      const r = await fetch(`${API_URL}/super/stores/${s.id}`, { method: 'DELETE', headers: authHeaders() });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Failed');
      flash(true, 'Store deleted');
      load();
    } catch (err: any) { flash(false, err.message); }
  };

  const activeCount = stores.filter((s) => s.isActive).length;
  const totalProducts = stores.reduce((sum, s) => sum + s.productCount, 0);
  const totalRevenue = stores.reduce((sum, s) => sum + s.totalRevenue, 0);

  return (
    <div className="space-y-6">
      {msg && (
        <div className={`p-3 rounded-xl text-center font-bold text-sm border ${msg.ok ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-rose-100 text-rose-700 border-rose-200'}`}>
          {msg.text}
        </div>
      )}

      {/* Platform KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { icon: <Building2 size={20} />, label: 'Total Tile Shops', value: String(stores.length), sub: `${activeCount} active`, color: 'text-fuchsia-600 bg-fuchsia-100' },
          { icon: <Package size={20} />, label: 'Platform Products', value: totalProducts.toLocaleString(), sub: 'Across all tenants', color: 'text-indigo-600 bg-indigo-100' },
          { icon: <TrendingUp size={20} />, label: 'Platform GMV', value: money(totalRevenue), sub: 'Total invoiced sales', color: 'text-emerald-600 bg-emerald-100' },
          { icon: <CheckCircle2 size={20} />, label: 'Plans Active', value: `${stores.filter(s => s.planTier === 'ENTERPRISE').length} Ent / ${stores.filter(s => s.planTier === 'PRO').length} Pro`, sub: `${stores.filter(s => s.planTier === 'STARTER').length} Starter`, color: 'text-amber-600 bg-amber-100' },
        ].map((c) => (
          <div key={c.label} className="bg-white/60 backdrop-blur-xl rounded-2xl p-4 border border-white/60 shadow-sm">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${c.color}`}>{c.icon}</div>
            <p className="text-xs font-bold text-slate-500">{c.label}</p>
            <p className="text-xl font-extrabold text-slate-800">{c.value}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-0.5">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Header + Add button */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/50 p-4 rounded-2xl border border-white/60">
        <div>
          <h2 className="font-extrabold text-slate-800 text-lg">SaaS Tenant Shops</h2>
          <p className="text-xs text-slate-500 font-semibold">Manage tile seller subscriptions, plans, expiry dates, and access.</p>
        </div>
        <button onClick={() => setShowAdd(v => !v)} className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white font-bold text-sm flex items-center gap-2 shadow active:scale-95">
          <Plus size={16} /> Onboard New Shop
        </button>
      </div>

      {showAdd && (
        <form onSubmit={createStore} className="bg-white/75 backdrop-blur-xl rounded-3xl p-5 border border-white/60 shadow-lg space-y-4">
          <h3 className="font-bold text-slate-800">Onboard New Tile Seller</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div><label className={labelCls}>Shop Name *</label><input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="e.g. Al-Noor Tiles" /></div>
            <div><label className={labelCls}>URL Slug (optional)</label><input value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} className={inputCls} placeholder="al-noor-tiles" /></div>
            <div>
              <label className={labelCls}>Subscription Plan</label>
              <select value={form.planTier} onChange={e => setForm({ ...form, planTier: e.target.value as PlanTier })} className={inputCls}>
                <option value="STARTER">Starter (Showroom + Calc)</option>
                <option value="PRO">Pro (+ POS, Stock, P&amp;L)</option>
                <option value="ENTERPRISE">Enterprise (+ Multi-Godown &amp; B2B)</option>
              </select>
            </div>
            <div><label className={labelCls}>Validity (Days, 0 = Unlimited)</label><input type="number" min="0" value={form.trialDays} onChange={e => setForm({ ...form, trialDays: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Owner Name</label><input value={form.ownerName} onChange={e => setForm({ ...form, ownerName: e.target.value })} className={inputCls} placeholder="Haji Tariq" /></div>
            <div><label className={labelCls}>WhatsApp / Phone</label><input value={form.ownerPhone} onChange={e => setForm({ ...form, ownerPhone: e.target.value })} className={inputCls} placeholder="92300..." /></div>
            <div><label className={labelCls}>Owner Login Username *</label><input required value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} className={inputCls} placeholder="alnoor" /></div>
            <div><label className={labelCls}>Owner Password *</label><input required type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className={inputCls} placeholder="••••••" /></div>
          </div>
          <button type="submit" className="px-6 py-2.5 rounded-xl bg-fuchsia-600 text-white font-bold text-sm active:scale-95">Create Shop &amp; Owner Account</button>
        </form>
      )}

      {/* Store cards */}
      <div className="space-y-3">
        {stores.map((s) => {
          const expired = Boolean(s.expiresAt && new Date(s.expiresAt) < new Date());
          const storefrontUrl = `${window.location.origin}/?store=${encodeURIComponent(s.slug)}`;
          return (
            <div key={s.id} className="bg-white/70 backdrop-blur-xl rounded-3xl p-4 border border-white/60 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[200px]">
                  <div className="flex items-center gap-2">
                    <p className="font-extrabold text-slate-800">{s.name}</p>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${PLAN_STYLE[s.planTier]}`}>{s.planTier}</span>
                    {!s.isActive && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 flex items-center gap-1"><ShieldAlert size={11} /> Suspended</span>}
                    {expired && s.isActive && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">Expired</span>}
                  </div>
                  <p className="text-xs text-slate-500 font-semibold mt-0.5">
                    Slug: <code>{s.slug}</code> · {s.ownerName || '—'}{s.ownerPhone ? ` (${s.ownerPhone})` : ''} · {s.productCount} tiles · {s.userCount} users · {s.invoiceCount} invoices ({money(s.totalRevenue)})
                  </p>
                  <p className="text-[11px] text-slate-500 font-semibold">
                    Expires: {s.expiresAt ? new Date(s.expiresAt).toLocaleDateString() : 'Unlimited'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a href={storefrontUrl} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 hover:bg-slate-50">
                    <ExternalLink size={13} /> Storefront
                  </a>
                  <select value={s.planTier} onChange={e => updateStore(s.id, { planTier: e.target.value as PlanTier })} className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold outline-none cursor-pointer">
                    <option value="STARTER">Starter</option>
                    <option value="PRO">Pro</option>
                    <option value="ENTERPRISE">Enterprise</option>
                  </select>
                  <button onClick={() => extendDays(s, 30)} className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold flex items-center gap-1" title="Extend 30 days">
                    <CalendarPlus size={13} /> +30d
                  </button>
                  <button onClick={() => extendDays(s, 365)} className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-bold" title="Extend 1 year">
                    +1yr
                  </button>
                  {s.id !== 'default-store' && (
                    <>
                      <button onClick={() => updateStore(s.id, { isActive: !s.isActive })} className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${s.isActive ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                        {s.isActive ? 'Suspend' : 'Activate'}
                      </button>
                      <button onClick={() => deleteStore(s)} className="p-2 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-xl"><Trash2 size={15} /></button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
