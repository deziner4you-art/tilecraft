import React, { useCallback, useEffect, useState } from 'react';
import { Shield, UserPlus, Trash2, Store, CheckCircle2 } from 'lucide-react';
import { B2BOrder, StaffUser, UserRole } from '../tileModuleTypes';
import { authHeaders, getAuthUser } from '../utils/authFetch';

import { API_URL } from '../utils/api';
import { uiConfirm } from '../utils/ui';
const inputCls = 'w-full px-3 py-2 rounded-xl border-2 border-slate-200 bg-white focus:border-purple-500 outline-none font-medium text-sm shadow-sm';
const labelCls = 'block text-[11px] font-bold text-slate-500 mb-1';
const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

const ROLE_LABEL: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  OWNER: 'Owner / Admin',
  CASHIER: 'Cashier / Sales',
  GODOWN_MANAGER: 'Godown Manager',
  B2B_DEALER: 'B2B Sub-Dealer',
};
const ROLE_BADGE: Record<UserRole, string> = {
  SUPER_ADMIN: 'bg-fuchsia-100 text-fuchsia-700',
  OWNER: 'bg-purple-100 text-purple-700',
  CASHIER: 'bg-indigo-100 text-indigo-700',
  GODOWN_MANAGER: 'bg-emerald-100 text-emerald-700',
  B2B_DEALER: 'bg-amber-100 text-amber-700',
};
const ORDER_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-700',
  APPROVED: 'bg-sky-100 text-sky-700',
  DISPATCHED: 'bg-emerald-100 text-emerald-700',
  REJECTED: 'bg-rose-100 text-rose-700',
};

export default function TeamB2BManager() {
  const me = getAuthUser();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [orders, setOrders] = useState<B2BOrder[]>([]);
  const [form, setForm] = useState({ name: '', username: '', phone: '', password: '', role: 'CASHIER' as UserRole });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const flash = (ok: boolean, text: string) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 4000); };

  const load = useCallback(async () => {
    try {
      const [uRes, oRes] = await Promise.all([
        fetch(`${API_URL}/users`, { headers: authHeaders() }),
        fetch(`${API_URL}/b2b/orders`, { headers: authHeaders() }),
      ]);
      if (uRes.ok) setUsers(await uRes.json());
      if (oRes.ok) setOrders(await oRes.json());
    } catch (e: any) { flash(false, e.message); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await fetch(`${API_URL}/users`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(form),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Failed');
      setForm({ name: '', username: '', phone: '', password: '', role: 'CASHIER' });
      flash(true, 'Account created ✔');
      load();
    } catch (err: any) { flash(false, err.message); }
  };

  const toggleActive = async (u: StaffUser) => {
    try {
      const r = await fetch(`${API_URL}/users/${u.id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Failed');
      load();
    } catch (err: any) { flash(false, err.message); }
  };

  const removeUser = async (id: string) => {
    if (!(await uiConfirm({ title: 'Delete User Account', message: 'Are you sure you want to permanently delete this user account?', confirmText: 'Delete' }))) return;
    try {
      const r = await fetch(`${API_URL}/users/${id}`, { method: 'DELETE', headers: authHeaders() });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Failed');
      load();
    } catch (err: any) { flash(false, err.message); }
  };

  const setOrderStatus = async (id: string, status: B2BOrder['status']) => {
    try {
      await fetch(`${API_URL}/b2b/orders/${id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status }),
      });
      flash(true, `Order marked ${status}`);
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

      {/* Create Staff / B2B Dealer */}
      <form onSubmit={addUser} className="bg-white/70 backdrop-blur-xl rounded-3xl p-5 border border-white/60 shadow-lg space-y-4">
        <h3 className="font-bold text-slate-800 flex items-center gap-2"><UserPlus size={18} className="text-purple-600" /> Add Staff Member or B2B Dealer</h3>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div><label className={labelCls}>Full Name *</label><input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="e.g. Kashif Traders" /></div>
          <div><label className={labelCls}>Username *</label><input required value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} className={inputCls} placeholder="kashif" /></div>
          <div><label className={labelCls}>Phone</label><input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className={inputCls} placeholder="0300..." /></div>
          <div><label className={labelCls}>Password *</label><input required type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className={inputCls} placeholder="••••••" /></div>
          <div>
            <label className={labelCls}>Role</label>
            <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value as UserRole })} className={inputCls}>
              <option value="CASHIER">Cashier / Sales</option>
              <option value="GODOWN_MANAGER">Godown Manager</option>
              <option value="B2B_DEALER">B2B Sub-Dealer</option>
              <option value="OWNER">Owner / Admin</option>
            </select>
          </div>
        </div>
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-purple-600 text-white font-bold text-sm active:scale-95">Create Account</button>
      </form>

      {/* Users list */}
      <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 p-5 shadow-lg space-y-3">
        <h3 className="font-bold text-slate-800 flex items-center gap-2"><Shield size={18} className="text-purple-600" /> Team &amp; B2B Dealer Accounts ({users.length})</h3>
        {users.map((u) => (
          <div key={u.id} className="bg-white/80 rounded-2xl p-3.5 border border-white shadow-sm flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[160px]">
              <p className="font-bold text-slate-800">{u.name} <span className="text-xs font-semibold text-slate-500">@{u.username}</span></p>
              <p className="text-xs text-slate-500 font-semibold">{u.phone || 'No phone'}</p>
            </div>
            <span className={`px-3 py-1 rounded-full text-[11px] font-bold ${ROLE_BADGE[u.role]}`}>{ROLE_LABEL[u.role]}</span>
            {u.id !== me?.id && (
              <>
                <button onClick={() => toggleActive(u)} className={`px-3 py-1 rounded-xl text-xs font-bold border ${u.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                  {u.isActive ? 'Active' : 'Disabled'}
                </button>
                <button onClick={() => removeUser(u.id)} className="p-2 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-xl"><Trash2 size={16} /></button>
              </>
            )}
          </div>
        ))}
      </div>

      {/* B2B Wholesale Orders */}
      <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 p-5 shadow-lg space-y-3">
        <h3 className="font-bold text-slate-800 flex items-center gap-2"><Store size={18} className="text-amber-600" /> B2B Dealer Bulk Orders ({orders.length})</h3>
        {orders.length === 0 ? (
          <p className="text-sm text-slate-500 italic">No B2B dealer orders yet. Create a B2B Sub-Dealer account above so retailers can log in and place bulk orders.</p>
        ) : orders.map((o) => (
          <div key={o.id} className="bg-white/80 rounded-2xl p-4 border border-white shadow-sm space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[160px]">
                <p className="font-bold text-slate-800">{o.dealerName}</p>
                <p className="text-xs text-slate-500 font-semibold">{o.dealerPhone || 'No phone'} · {new Date(o.createdAt).toLocaleString()}</p>
              </div>
              <p className="font-extrabold text-slate-800">{money(o.total)}</p>
              <select value={o.status} onChange={e => setOrderStatus(o.id, e.target.value as B2BOrder['status'])} className={`text-xs font-bold rounded-full px-3 py-1.5 outline-none cursor-pointer ${ORDER_STYLE[o.status]}`}>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="DISPATCHED">Dispatched</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
            <ul className="text-xs text-slate-600 list-disc pl-5">
              {o.items.map((it, idx) => <li key={idx}>{it.name} — {it.qty} {it.unit} @ {money(it.rate)}</li>)}
            </ul>
            {o.note && <p className="text-xs font-semibold text-slate-500">Note: {o.note}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
