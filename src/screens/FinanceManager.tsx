import React, { useCallback, useEffect, useState } from 'react';
import { TrendingUp, Users, Truck, Receipt, Plus, Trash2, ChevronDown, ChevronUp, ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { Expense, LedgerEntry, Party, PartyType, PaymentMethod, PnLReport } from '../tileModuleTypes';
import { authHeaders } from '../utils/authFetch';

import { API_URL } from '../utils/api';
import { uiConfirm } from '../utils/ui';
const inputCls = 'w-full px-3 py-2 rounded-xl border-2 border-slate-200 bg-white focus:border-teal-500 outline-none font-medium text-sm shadow-sm';
const labelCls = 'block text-[11px] font-bold text-slate-500 mb-1';
const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

const EXPENSE_CATEGORIES = [
  'Labor / Loading',
  'Electricity & Utilities',
  'Rent',
  'Transport / Delivery',
  'Tea & Hospitality',
  'Maintenance',
  'Marketing',
  'Other',
];

type SubView = 'pnl' | 'customers' | 'suppliers' | 'expenses';
type Range = 'today' | '7d' | 'month' | 'all';

function rangeBounds(r: Range): { from?: string; to?: string } {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (r === 'all') return {};
  if (r === '7d') start.setDate(start.getDate() - 6);
  if (r === 'month') start.setDate(1);
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}

async function call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export default function FinanceManager() {
  const [view, setView] = useState<SubView>('pnl');
  const [range, setRange] = useState<Range>('month');
  const [pnl, setPnl] = useState<PnLReport | null>(null);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [suppliers, setSuppliers] = useState<Party[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const flash = (ok: boolean, text: string) => {
    setMsg({ ok, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const loadAll = useCallback(async () => {
    const { from, to } = rangeBounds(range);
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    try {
      const [p, c, s, e] = await Promise.all([
        call<PnLReport>('GET', `/finance/pnl?${qs}`),
        call<Party[]>('GET', '/parties?type=CUSTOMER'),
        call<Party[]>('GET', '/parties?type=SUPPLIER'),
        call<Expense[]>('GET', `/expenses?${qs}`),
      ]);
      setPnl(p); setCustomers(c); setSuppliers(s); setExpenses(e);
    } catch (err: any) {
      flash(false, err.message);
    }
  }, [range]);

  useEffect(() => { loadAll(); }, [loadAll]);

  return (
    <div className="space-y-6">
      {msg && (
        <div className={`p-3 rounded-xl text-center font-bold text-sm border ${msg.ok ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-rose-100 text-rose-700 border-rose-200'}`}>
          {msg.text}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/40 p-3 rounded-2xl border border-white/50">
        <div className="flex flex-wrap bg-white/60 p-1 rounded-xl border border-white gap-1">
          {([
            ['pnl', 'P&L Dashboard', <TrendingUp size={15} />],
            ['customers', `Customer Udhaar (${customers.length})`, <Users size={15} />],
            ['suppliers', `Supplier Payables (${suppliers.length})`, <Truck size={15} />],
            ['expenses', 'Daily Expenses', <Receipt size={15} />],
          ] as [SubView, string, React.ReactNode][]).map(([k, label, icon]) => (
            <button key={k} onClick={() => setView(k)} className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${view === k ? 'bg-teal-600 text-white shadow' : 'text-slate-600 hover:bg-white'}`}>
              {icon} {label}
            </button>
          ))}
        </div>

        {(view === 'pnl' || view === 'expenses') && (
          <div className="flex bg-white/60 p-1 rounded-xl border border-white">
            {([['today', 'Today'], ['7d', '7 Days'], ['month', 'This Month'], ['all', 'All Time']] as [Range, string][]).map(([k, label]) => (
              <button key={k} onClick={() => setRange(k)} className={`px-3 py-1 rounded-lg text-xs font-bold ${range === k ? 'bg-slate-800 text-white' : 'text-slate-500 hover:text-slate-700'}`}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {view === 'pnl' && pnl && <PnLView pnl={pnl} />}
      {view === 'customers' && <PartiesView type="CUSTOMER" parties={customers} onChanged={loadAll} flash={flash} />}
      {view === 'suppliers' && <PartiesView type="SUPPLIER" parties={suppliers} onChanged={loadAll} flash={flash} />}
      {view === 'expenses' && <ExpensesView expenses={expenses} onChanged={loadAll} flash={flash} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. P&L Dashboard
// ---------------------------------------------------------------------------
function PnLView({ pnl }: { pnl: PnLReport }) {
  const profitable = pnl.netProfit >= 0;
  return (
    <div className="space-y-6">
      <div className={`rounded-3xl p-6 text-white shadow-xl ${profitable ? 'bg-gradient-to-br from-emerald-500 to-teal-600' : 'bg-gradient-to-br from-rose-500 to-pink-600'}`}>
        <p className="text-xs font-bold uppercase tracking-widest text-white/80">Net Profit &amp; Loss</p>
        <p className="text-4xl font-black mt-1">{money(pnl.netProfit)}</p>
        <p className="text-xs font-semibold text-white/80 mt-2">
          Gross Profit ({money(pnl.grossProfit)}) − Breakage Loss ({money(pnl.breakageLoss)}) − Expenses ({money(pnl.operatingExpenses)})
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Sales Revenue', value: money(pnl.revenue), sub: `${pnl.invoiceCount} invoice(s) · Disc ${money(pnl.discounts)}`, color: 'text-indigo-600 bg-indigo-100', icon: <TrendingUp size={18} /> },
          { label: 'Cost of Goods (COGS)', value: money(pnl.cogs), sub: `Gross Profit: ${money(pnl.grossProfit)}`, color: 'text-sky-600 bg-sky-100', icon: <Wallet size={18} /> },
          { label: 'Breakage + Expenses', value: money(pnl.breakageLoss + pnl.operatingExpenses), sub: `Breakage ${money(pnl.breakageLoss)} · Exp ${money(pnl.operatingExpenses)}`, color: 'text-rose-600 bg-rose-100', icon: <Receipt size={18} /> },
          { label: 'Udhaar vs Payables', value: money(pnl.receivablesTotal), sub: `To Collect · Owe Suppliers ${money(pnl.payablesTotal)}`, color: 'text-amber-600 bg-amber-100', icon: <Users size={18} /> },
        ].map((c) => (
          <div key={c.label} className="bg-white/60 backdrop-blur-xl rounded-2xl p-4 border border-white/60 shadow-sm">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${c.color}`}>{c.icon}</div>
            <p className="text-xs font-bold text-slate-500">{c.label}</p>
            <p className="text-xl font-extrabold text-slate-800">{c.value}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-0.5">{c.sub}</p>
          </div>
        ))}
      </div>

      {pnl.expensesByCategory.length > 0 && (
        <div className="bg-white/60 backdrop-blur-xl rounded-3xl p-5 border border-white/60 shadow-sm space-y-3">
          <h3 className="font-bold text-slate-800 text-sm">Expenses by Category</h3>
          {pnl.expensesByCategory.map((e) => {
            const pct = pnl.operatingExpenses > 0 ? Math.round((e.amount / pnl.operatingExpenses) * 100) : 0;
            return (
              <div key={e.category} className="space-y-1">
                <div className="flex justify-between text-xs font-bold text-slate-700">
                  <span>{e.category} ({e.count})</span>
                  <span>{money(e.amount)} ({pct}%)</span>
                </div>
                <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div className="h-full bg-teal-500 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2 & 3. Customer & Supplier Ledgers
// ---------------------------------------------------------------------------
function PartiesView({ type, parties, onChanged, flash }: {
  type: PartyType;
  parties: Party[];
  onChanged: () => void;
  flash: (ok: boolean, text: string) => void;
}) {
  const isCust = type === 'CUSTOMER';
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', company: '', address: '', openingBalance: '', note: '' });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [entryForm, setEntryForm] = useState({ entryType: 'PAYMENT' as 'CHARGE' | 'PAYMENT', amount: '', method: 'CASH', note: '' });

  const totalBalance = parties.reduce((s, p) => s + Math.max(0, p.currentBalance), 0);

  const loadLedger = async (id: string) => {
    try {
      const data = await call<{ party: Party; entries: LedgerEntry[] }>('GET', `/parties/${id}/ledger`);
      setLedger(data.entries);
    } catch (e: any) { flash(false, e.message); }
  };

  const toggle = (id: string) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    loadLedger(id);
  };

  const addParty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await call('POST', '/parties', { type, ...form, openingBalance: Number(form.openingBalance) || 0 });
      setForm({ name: '', phone: '', company: '', address: '', openingBalance: '', note: '' });
      setShowAdd(false);
      flash(true, `${isCust ? 'Customer' : 'Supplier'} added ✔`);
      onChanged();
    } catch (err: any) { flash(false, err.message); }
  };

  const addEntry = async (e: React.FormEvent, partyId: string) => {
    e.preventDefault();
    try {
      await call('POST', `/parties/${partyId}/ledger`, { ...entryForm, amount: Number(entryForm.amount) || 0 });
      setEntryForm({ entryType: 'PAYMENT', amount: '', method: 'CASH', note: '' });
      flash(true, 'Ledger entry saved ✔');
      await loadLedger(partyId);
      onChanged();
    } catch (err: any) { flash(false, err.message); }
  };

  const deleteEntry = async (entryId: string, partyId: string) => {
    if (!(await uiConfirm({ title: 'Delete Ledger Entry', message: 'Are you sure you want to delete this ledger entry?', confirmText: 'Delete' }))) return;
    try {
      await call('DELETE', `/ledger/${entryId}`);
      await loadLedger(partyId);
      onChanged();
    } catch (err: any) { flash(false, err.message); }
  };

  const deleteParty = async (id: string) => {
    if (!(await uiConfirm({ title: `Delete ${isCust ? 'Customer' : 'Supplier'}`, message: `Delete this ${isCust ? 'customer' : 'supplier'} and all their ledger history?`, confirmText: 'Delete' }))) return;
    try {
      await call('DELETE', `/parties/${id}`);
      if (expanded === id) setExpanded(null);
      onChanged();
    } catch (err: any) { flash(false, err.message); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/60 backdrop-blur-xl rounded-2xl p-4 border border-white/60 shadow-sm">
        <div>
          <p className="text-xs font-bold text-slate-500">{isCust ? 'Total Customer Udhaar (Receivable)' : 'Total Supplier Payables'}</p>
          <p className={`text-2xl font-extrabold ${isCust ? 'text-amber-600' : 'text-rose-600'}`}>{money(totalBalance)}</p>
        </div>
        <button onClick={() => setShowAdd((v) => !v)} className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-bold text-sm flex items-center gap-2 shadow active:scale-95">
          <Plus size={16} /> Add {isCust ? 'Customer' : 'Supplier'}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={addParty} className="bg-white/70 backdrop-blur-xl rounded-3xl p-5 border border-white/60 shadow-lg space-y-3">
          <h4 className="font-bold text-slate-800">New {isCust ? 'Customer / Contractor' : 'Supplier / Importer'}</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><label className={labelCls}>Name *</label><input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder={isCust ? 'e.g. Bilal Contractor' : 'e.g. Master Tiles Factory'} /></div>
            <div><label className={labelCls}>Phone</label><input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className={inputCls} placeholder="0300..." /></div>
            <div><label className={labelCls}>{isCust ? 'Company / Site' : 'Company / Country'}</label><input value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} className={inputCls} /></div>
            <div><label className={labelCls}>Opening Balance (PKR)</label><input type="number" step="any" value={form.openingBalance} onChange={e => setForm({ ...form, openingBalance: e.target.value })} className={inputCls} placeholder="0" /></div>
            <div className="sm:col-span-2"><label className={labelCls}>Address / Note</label><input value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} className={inputCls} /></div>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-teal-600 text-white font-bold text-sm active:scale-95">Save {isCust ? 'Customer' : 'Supplier'}</button>
        </form>
      )}

      <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 shadow-xl overflow-hidden">
        {parties.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500 italic">No {isCust ? 'customers' : 'suppliers'} added yet.</p>
        ) : parties.map((p) => (
          <div key={p.id} className="border-b border-white/70 last:border-b-0">
            <div className="p-4 flex flex-wrap items-center gap-3 hover:bg-white/50">
              <button onClick={() => toggle(p.id)} className="flex-1 text-left flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[160px]">
                  <p className="font-bold text-slate-800">{p.name}{p.company ? <span className="text-xs font-semibold text-slate-500"> · {p.company}</span> : ''}</p>
                  <p className="text-xs text-slate-500 font-semibold">{p.phone || 'No phone'} · {p.entryCount} entries</p>
                </div>
                <div className="text-right">
                  <p className={`font-extrabold ${p.currentBalance > 0 ? (isCust ? 'text-amber-600' : 'text-rose-600') : 'text-emerald-600'}`}>
                    {money(Math.abs(p.currentBalance))}
                  </p>
                  <p className="text-[11px] font-bold text-slate-500">
                    {p.currentBalance > 0 ? (isCust ? 'Udhaar Due' : 'Payable') : p.currentBalance < 0 ? 'Advance Credit' : 'Settled'}
                  </p>
                </div>
                {expanded === p.id ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
              </button>
              <button onClick={() => deleteParty(p.id)} className="p-2 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-xl" title="Delete"><Trash2 size={16} /></button>
            </div>

            {expanded === p.id && (
              <div className="px-4 pb-4 space-y-4">
                <form onSubmit={(e) => addEntry(e, p.id)} className="bg-slate-50 rounded-2xl p-3 border border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                  <div>
                    <label className={labelCls}>Type</label>
                    <select value={entryForm.entryType} onChange={e => setEntryForm({ ...entryForm, entryType: e.target.value as 'CHARGE' | 'PAYMENT' })} className={inputCls}>
                      <option value="PAYMENT">{isCust ? 'Payment Received (−)' : 'Payment Sent (−)'}</option>
                      <option value="CHARGE">{isCust ? 'Manual Charge / Udhaar (+)' : 'Purchase / Bill (+)'}</option>
                    </select>
                  </div>
                  <div><label className={labelCls}>Amount (PKR)</label><input required type="number" min="1" step="any" value={entryForm.amount} onChange={e => setEntryForm({ ...entryForm, amount: e.target.value })} className={inputCls} placeholder="0" /></div>
                  <div>
                    <label className={labelCls}>Method</label>
                    <select value={entryForm.method} onChange={e => setEntryForm({ ...entryForm, method: e.target.value })} className={inputCls}>
                      <option value="CASH">Cash</option><option value="BANK_TRANSFER">Bank Transfer</option><option value="CARD">Card</option><option value="CREDIT">Credit</option>
                    </select>
                  </div>
                  <div><label className={labelCls}>Note</label><input value={entryForm.note} onChange={e => setEntryForm({ ...entryForm, note: e.target.value })} className={inputCls} placeholder="e.g. Cash slip #12" /></div>
                  <button type="submit" className="py-2 rounded-xl bg-teal-600 text-white font-bold text-sm active:scale-95">Record</button>
                </form>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-slate-500">
                        <th className="py-1.5 pr-3">Date</th><th className="pr-3">Type</th><th className="pr-3">Method</th><th className="pr-3">Note</th><th className="text-right pr-3">Amount</th><th className="text-right pr-2">Balance</th><th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.map((e) => (
                        <tr key={e.id} className="border-t border-white/80 text-slate-700">
                          <td className="py-1.5 pr-3 whitespace-nowrap">{new Date(e.entryDate).toLocaleDateString()}</td>
                          <td className="pr-3 font-bold">
                            {e.entryType === 'CHARGE'
                              ? <span className="text-amber-600 inline-flex items-center gap-1"><ArrowUpRight size={13} />{isCust ? 'Bill/Charge' : 'Purchase'}</span>
                              : <span className="text-emerald-600 inline-flex items-center gap-1"><ArrowDownLeft size={13} />Payment</span>}
                          </td>
                          <td className="pr-3">{e.method || '—'}</td>
                          <td className="pr-3">{e.note || '—'}</td>
                          <td className="text-right pr-3 font-bold">{e.entryType === 'CHARGE' ? '+' : '−'}{money(e.amount)}</td>
                          <td className="text-right pr-2 font-extrabold">{money(e.runningBalance)}</td>
                          <td className="text-right">
                            {!e.referenceId && (
                              <button onClick={() => deleteEntry(e.id, p.id)} className="text-rose-400 hover:text-rose-600 p-1"><Trash2 size={14} /></button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {p.openingBalance !== 0 && (
                        <tr className="border-t border-white/80 text-slate-500 italic">
                          <td colSpan={5} className="py-1.5">Opening Balance</td>
                          <td className="text-right pr-2 font-bold">{money(p.openingBalance)}</td>
                          <td></td>
                        </tr>
                      )}
                      {ledger.length === 0 && p.openingBalance === 0 && (
                        <tr><td colSpan={7} className="py-4 text-center italic text-slate-500">No transactions yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Daily Shop Expenses
// ---------------------------------------------------------------------------
function ExpensesView({ expenses, onChanged, flash }: {
  expenses: Expense[];
  onChanged: () => void;
  flash: (ok: boolean, text: string) => void;
}) {
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [note, setNote] = useState('');

  const total = expenses.reduce((s, e) => s + e.amount, 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await call('POST', '/expenses', { category, amount: Number(amount) || 0, paymentMethod, note });
      setAmount(''); setNote('');
      flash(true, 'Expense logged ✔');
      onChanged();
    } catch (err: any) { flash(false, err.message); }
  };

  const remove = async (id: string) => {
    if (!(await uiConfirm({ title: 'Delete Expense', message: 'Are you sure you want to delete this expense record?', confirmText: 'Delete' }))) return;
    try { await call('DELETE', `/expenses/${id}`); onChanged(); } catch (err: any) { flash(false, err.message); }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="bg-white/70 backdrop-blur-xl rounded-3xl p-5 border border-white/60 shadow-lg grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
        <div>
          <label className={labelCls}>Category</label>
          <select value={category} onChange={e => setCategory(e.target.value)} className={inputCls}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div><label className={labelCls}>Amount (PKR) *</label><input required type="number" min="1" step="any" value={amount} onChange={e => setAmount(e.target.value)} className={inputCls} placeholder="0" /></div>
        <div>
          <label className={labelCls}>Paid via</label>
          <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as PaymentMethod)} className={inputCls}>
            <option value="CASH">Cash</option><option value="BANK_TRANSFER">Bank Transfer</option><option value="CARD">Card</option>
          </select>
        </div>
        <div><label className={labelCls}>Note</label><input value={note} onChange={e => setNote(e.target.value)} className={inputCls} placeholder="e.g. Truck unloading" /></div>
        <button type="submit" className="py-2.5 rounded-xl bg-teal-600 text-white font-bold text-sm flex items-center justify-center gap-1 active:scale-95"><Plus size={16} /> Add Expense</button>
      </form>

      <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 shadow-xl overflow-hidden">
        <div className="p-4 flex justify-between items-center border-b border-white/70">
          <h3 className="font-bold text-slate-800">Recorded Expenses ({expenses.length})</h3>
          <span className="font-extrabold text-rose-600">{money(total)}</span>
        </div>
        {expenses.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500 italic">No expenses in this period.</p>
        ) : expenses.map((ex) => (
          <div key={ex.id} className="p-3.5 border-b border-white/70 last:border-b-0 flex items-center gap-3">
            <div className="flex-1">
              <p className="font-bold text-slate-800 text-sm">{ex.category}</p>
              <p className="text-xs text-slate-500 font-semibold">{new Date(ex.expenseDate).toLocaleString()} · {ex.paymentMethod}{ex.note ? ` · ${ex.note}` : ''}</p>
            </div>
            <span className="font-extrabold text-rose-600">{money(ex.amount)}</span>
            <button onClick={() => remove(ex.id)} className="p-2 bg-rose-50 text-rose-500 hover:bg-rose-100 rounded-xl"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
