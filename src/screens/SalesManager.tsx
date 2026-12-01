import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, Ban, HandCoins, ChevronDown, ChevronUp, TrendingUp, Wallet, Receipt, AlertCircle } from 'lucide-react';
import { useTileContext } from '../context/TileContext';
import { Invoice, JobOrder, PaymentMethod, SalesSummary } from '../tileModuleTypes';
import { printInvoice, invoiceNumber } from '../utils/invoicePrint';
import { authHeaders } from '../utils/authFetch';

import { API_URL } from '../utils/api';
import { uiPrompt } from '../utils/ui';
const inputCls = 'px-3 py-2 rounded-xl border-2 border-slate-200 bg-white focus:border-amber-500 outline-none font-medium text-sm shadow-sm';
const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

const STATUS_STYLE: Record<string, string> = {
  PAID: 'bg-emerald-100 text-emerald-700',
  PARTIAL: 'bg-amber-100 text-amber-700',
  UNPAID: 'bg-rose-100 text-rose-700',
  VOID: 'bg-slate-200 text-slate-500 line-through',
};
const JOB_STATUSES: JobOrder['status'][] = ['PLACED', 'IN_PRODUCTION', 'QUALITY_CHECK', 'READY', 'DELIVERED', 'CANCELLED'];
const JOB_LABEL: Record<string, string> = {
  PLACED: 'Order Placed', IN_PRODUCTION: 'In Production', QUALITY_CHECK: 'Quality Check', READY: 'Ready', DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
};
const METHOD_LABEL: Record<string, string> = { CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank' };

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
  const res = await fetch(`${API_URL}${path}`, { method, headers: authHeaders({ 'Content-Type': 'application/json' }), body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export default function SalesManager() {
  const { settings, refreshProducts } = useTileContext();
  const [range, setRange] = useState<Range>('today');
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [jobs, setJobs] = useState<JobOrder[]>([]);
  const [q, setQ] = useState('');
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const flash = (ok: boolean, text: string) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 4000); };

  const load = useCallback(async () => {
    const { from, to } = rangeBounds(range);
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const listQs = new URLSearchParams(qs);
    if (q.trim()) listQs.set('q', q.trim());
    if (unpaidOnly) { listQs.set('unpaid', '1'); listQs.delete('from'); listQs.delete('to'); }
    try {
      const [s, list, j] = await Promise.all([
        call<SalesSummary>('GET', `/sales/summary?${qs}`),
        call<Invoice[]>('GET', `/invoices?${listQs}`),
        call<JobOrder[]>('GET', '/job-orders?active=1'),
      ]);
      setSummary(s); setInvoices(list); setJobs(j);
    } catch (e: any) { flash(false, e.message); }
  }, [range, q, unpaidOnly]);

  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const toggle = async (id: string) => {
    if (open === id) { setOpen(null); setDetail(null); return; }
    setOpen(id); setDetail(null); setPayAmount('');
    try { setDetail(await call<Invoice>('GET', `/invoices/${id}`)); } catch (e: any) { flash(false, e.message); }
  };

  const collect = async (inv: Invoice) => {
    try {
      const updated = await call<Invoice>('POST', `/invoices/${inv.id}/payments`, { method: payMethod, amount: Number(payAmount) || 0 });
      setDetail(updated); setPayAmount('');
      flash(true, 'Payment recorded ✔');
      load();
    } catch (e: any) { flash(false, e.message); }
  };

  const voidInvoice = async (inv: Invoice) => {
    const reason = await uiPrompt({
      title: `Void ${invoiceNumber(inv.invoiceNo)}`,
      message: 'All sold stock will be returned to its batch and any active custom job orders will be cancelled. Enter a reason:',
      placeholder: 'e.g. Customer changed design',
      confirmText: 'Void Invoice',
      danger: true,
    });
    if (reason === null) return;
    try {
      setDetail(await call<Invoice>('POST', `/invoices/${inv.id}/void`, { reason }));
      flash(true, 'Invoice voided and stock restored ✔');
      load(); refreshProducts();
    } catch (e: any) { flash(false, e.message); }
  };

  const setJobStatus = async (id: string, status: string) => {
    try { await call('PUT', `/job-orders/${id}`, { status }); load(); } catch (e: any) { flash(false, e.message); }
  };

  const cards = useMemo(() => summary ? [
    { icon: <Receipt size={20} />, label: `Invoices`, value: String(summary.invoiceCount), sub: `Discounts ${money(summary.discounts)}`, color: 'text-indigo-600 bg-indigo-100' },
    { icon: <TrendingUp size={20} />, label: 'Revenue', value: money(summary.revenue), sub: `Gross profit ${money(summary.grossProfit)}`, color: 'text-emerald-600 bg-emerald-100' },
    { icon: <Wallet size={20} />, label: 'Collected', value: money(summary.collectedTotal), sub: summary.collected.map(c => `${METHOD_LABEL[c.method] || c.method} ${money(c.amount)}`).join(' · ') || '—', color: 'text-sky-600 bg-sky-100' },
    { icon: <AlertCircle size={20} />, label: 'Outstanding (all time)', value: money(summary.outstanding), sub: `${summary.outstandingCount} unpaid invoice(s)`, color: 'text-amber-600 bg-amber-100' },
  ] : [], [summary]);

  return (
    <div className="space-y-6">
      {msg && <div className={`p-3 rounded-xl text-center font-bold text-sm border ${msg.ok ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-rose-100 text-rose-700 border-rose-200'}`}>{msg.text}</div>}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex bg-white/60 p-1 rounded-xl border border-white">
          {([['today', 'Today'], ['7d', '7 Days'], ['month', 'This Month'], ['all', 'All Time']] as [Range, string][]).map(([k, label]) => (
            <button key={k} onClick={() => setRange(k)} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${range === k ? 'bg-amber-500 text-white shadow' : 'text-slate-500 hover:text-slate-700'}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map(c => (
          <div key={c.label} className="bg-white/60 backdrop-blur-xl rounded-2xl p-4 border border-white/60 shadow-sm">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${c.color}`}>{c.icon}</div>
            <p className="text-xs font-bold text-slate-500">{c.label}</p>
            <p className="text-xl font-extrabold text-slate-800">{c.value}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-0.5">{c.sub}</p>
          </div>
        ))}
      </div>

      {summary && summary.topProducts.length > 0 && (
        <div className="bg-white/60 backdrop-blur-xl rounded-2xl p-4 border border-white/60 shadow-sm">
          <p className="text-xs font-extrabold text-slate-600 uppercase tracking-wider mb-2">Top sellers</p>
          <div className="flex flex-wrap gap-2">
            {summary.topProducts.map(t => <span key={t.name} className="text-xs font-bold bg-white rounded-full px-3 py-1 border border-slate-200 text-slate-700">{t.name} · {money(t.revenue)}</span>)}
          </div>
        </div>
      )}

      {/* Custom job orders */}
      {jobs.length > 0 && (
        <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 p-4 shadow-sm">
          <h3 className="font-bold text-slate-800 mb-3">Custom Job Orders ({jobs.length} active)</h3>
          <div className="space-y-2">
            {jobs.map(j => (
              <div key={j.id} className="flex flex-wrap items-center gap-3 bg-white/80 rounded-2xl p-3 border border-white">
                <div className="flex-1 min-w-[180px]">
                  <p className="font-bold text-slate-800 text-sm">{j.productName} <span className="text-slate-500 font-semibold">× {j.quantity}</span></p>
                  <p className="text-xs text-slate-500 font-semibold">{invoiceNumber(j.invoiceNo || 0)} · {j.customerName || 'Walk-in'} {j.customerPhone ? `· ${j.customerPhone}` : ''}{j.specs ? ` · ${j.specs}` : ''}</p>
                </div>
                {j.expectedReadyDate && <span className="text-xs font-bold text-slate-600">Ready by {new Date(j.expectedReadyDate).toLocaleDateString()}</span>}
                {(j.balanceDue || 0) > 0 && <span className="text-xs font-bold text-amber-600">Due {money(j.balanceDue!)}</span>}
                <select value={j.status} onChange={e => setJobStatus(j.id, e.target.value)} className="text-xs font-bold rounded-full px-3 py-1.5 bg-sky-100 text-sky-700 outline-none cursor-pointer">
                  {JOB_STATUSES.map(s => <option key={s} value={s}>{JOB_LABEL[s]}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invoice list */}
      <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 shadow-xl overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-3 border-b border-white/70">
          <h3 className="font-bold text-slate-800 mr-auto">Sales History</h3>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search invoice #, name, phone" className={`${inputCls} w-64`} />
          <label className="flex items-center gap-2 text-sm font-bold text-slate-600 cursor-pointer">
            <input type="checkbox" checked={unpaidOnly} onChange={e => setUnpaidOnly(e.target.checked)} className="accent-amber-500" /> Unpaid only
          </label>
        </div>
        {invoices.length === 0 ? <p className="p-8 text-center text-sm text-slate-500 italic">No invoices found.</p> : invoices.map(inv => (
          <div key={inv.id} className="border-b border-white/70 last:border-b-0">
            <button onClick={() => toggle(inv.id)} className="w-full text-left p-4 flex flex-wrap items-center gap-3 hover:bg-white/50">
              <div className="min-w-[110px]">
                <p className="font-extrabold text-slate-800">{invoiceNumber(inv.invoiceNo)}</p>
                <p className="text-[11px] font-semibold text-slate-500">{new Date(inv.createdAt).toLocaleString()}</p>
              </div>
              <p className="flex-1 min-w-[120px] font-semibold text-slate-700 text-sm">{inv.customerName || 'Walk-in'}{inv.customerPhone ? <span className="text-slate-500"> · {inv.customerPhone}</span> : ''}</p>
              <div className="text-right">
                <p className="font-extrabold text-slate-800">{money(inv.total)}</p>
                {inv.balanceDue > 0 && inv.status !== 'VOID' && <p className="text-[11px] font-bold text-amber-600">Due {money(inv.balanceDue)}</p>}
              </div>
              <span className={`px-3 py-1 rounded-full text-[11px] font-bold ${STATUS_STYLE[inv.status]}`}>{inv.status}</span>
              {open === inv.id ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
            </button>

            {open === inv.id && detail && detail.id === inv.id && (
              <div className="px-4 pb-4 space-y-3">
                <table className="w-full text-xs">
                  <thead><tr className="text-left text-slate-500"><th className="py-1">Item</th><th>Qty</th><th className="text-right">Rate</th><th className="text-right">Amount</th></tr></thead>
                  <tbody>
                    {detail.items?.map(it => (
                      <tr key={it.id} className="border-t border-white/80 text-slate-700">
                        <td className="py-1.5 font-semibold">{it.productName}{it.batchLabel ? <span className="text-slate-500 font-normal"> · {it.batchLabel}</span> : ''}</td>
                        <td>{it.pricingMode === 'PER_BOX' ? `${it.boxes} box${it.looseTiles ? ` + ${it.looseTiles} tiles` : ''}` : it.quantity}</td>
                        <td className="text-right">{money(it.unitPrice)}</td>
                        <td className="text-right font-bold">{money(it.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs font-semibold text-slate-600">
                  Subtotal {money(detail.subtotal)}{detail.discount > 0 ? ` · Discount ${money(detail.discount)}` : ''} · Paid {money(detail.paidAmount)} ({detail.payments?.map(p => `${METHOD_LABEL[p.method]} ${money(p.amount)}`).join(', ') || 'none'})
                  {detail.note ? ` · ${detail.note}` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => printInvoice(detail, settings)} className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-sm flex items-center gap-2 hover:bg-slate-50"><Printer size={16} /> Print</button>
                  {detail.status !== 'VOID' && detail.balanceDue > 0 && (
                    <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl p-1.5">
                      <select value={payMethod} onChange={e => setPayMethod(e.target.value as PaymentMethod)} className={`${inputCls} py-1.5`}>
                        <option value="CASH">Cash</option><option value="CARD">Card</option><option value="BANK_TRANSFER">Bank</option>
                      </select>
                      <input type="number" min="0" value={payAmount} onChange={e => setPayAmount(e.target.value)} placeholder={`Max ${Math.round(detail.balanceDue)}`} className={`${inputCls} w-32 py-1.5`} />
                      <button onClick={() => setPayAmount(String(detail.balanceDue))} className="text-[11px] font-bold text-amber-700 hover:underline">Full</button>
                      <button onClick={() => collect(detail)} className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-bold text-sm flex items-center gap-1"><HandCoins size={15} /> Collect</button>
                    </div>
                  )}
                  {detail.status !== 'VOID' && (
                    <button onClick={() => voidInvoice(detail)} className="ml-auto px-4 py-2 rounded-xl bg-rose-50 text-rose-600 font-bold text-sm flex items-center gap-2 hover:bg-rose-100"><Ban size={16} /> Void</button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
