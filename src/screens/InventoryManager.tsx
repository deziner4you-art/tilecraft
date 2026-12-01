import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { PackagePlus, AlertTriangle, Boxes, Wallet, Warehouse as WarehouseIcon, History, ChevronDown, ChevronUp } from 'lucide-react';
import { InventoryRow, ProductBatch, StockMovement, Warehouse, TileType } from '../tileModuleTypes';
import { useTileContext } from '../context/TileContext';
import { authHeaders } from '../utils/authFetch';

import { API_URL } from '../utils/api';

const inputCls = 'w-full px-3 py-2.5 rounded-xl border-2 border-slate-200 bg-white focus:border-emerald-500 outline-none font-medium text-sm shadow-sm';
const labelCls = 'block text-xs font-bold text-slate-600 mb-1';

const STATUS_STYLE: Record<string, string> = {
  IN_STOCK: 'bg-emerald-100 text-emerald-700',
  LOW_STOCK: 'bg-amber-100 text-amber-700',
  OUT_OF_STOCK: 'bg-rose-100 text-rose-700',
  MADE_TO_ORDER: 'bg-sky-100 text-sky-700',
};
const STATUS_LABEL: Record<string, string> = {
  IN_STOCK: 'In Stock', LOW_STOCK: 'Low Stock', OUT_OF_STOCK: 'Out of Stock', MADE_TO_ORDER: 'Made to Order',
};
const UNIT_LABEL: Record<string, string> = {
  PER_BOX: 'boxes', PER_SQFT: 'units', PER_SQM: 'units', PER_RUNNING_FT: 'units', PER_PIECE: 'pcs',
};

const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

type BatchAction = { kind: 'breakage' | 'adjust' | 'reserve' | 'release' | 'transfer'; batch: ProductBatch } | null;

export default function InventoryManager() {
  const { products } = useTileContext();
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [typeFilter, setTypeFilter] = useState<'ALL' | TileType>('ALL');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [showStockIn, setShowStockIn] = useState(false);
  const [showMovements, setShowMovements] = useState(false);
  const [batchAction, setBatchAction] = useState<BatchAction>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const flash = (ok: boolean, text: string) => {
    setMsg({ ok, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const refresh = useCallback(async () => {
    try {
      const [inv, wh, mv] = await Promise.all([
        api<InventoryRow[]>('GET', '/inventory'),
        api<Warehouse[]>('GET', '/warehouses'),
        api<StockMovement[]>('GET', '/stock/movements?limit=50'),
      ]);
      setInventory(inv);
      setWarehouses(wh);
      setMovements(mv);
    } catch (e: any) {
      flash(false, e.message);
    }
  }, []);

  const loadBatches = useCallback(async (productId: string) => {
    try {
      setBatches(await api<ProductBatch[]>('GET', `/products/${productId}/batches`));
    } catch (e: any) {
      flash(false, e.message);
    }
  }, []);

  // Re-fetch when catalog products change (add/delete elsewhere)
  useEffect(() => { refresh(); }, [refresh, products.length]);

  const toggleExpand = (id: string) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    setBatchAction(null);
    loadBatches(id);
  };

  const afterChange = async (text: string, productId?: string) => {
    flash(true, text);
    await refresh();
    if (productId && expanded === productId) await loadBatches(productId);
    setBatchAction(null);
  };

  const filtered = useMemo(
    () => inventory.filter(r => typeFilter === 'ALL' || r.tileType === typeFilter),
    [inventory, typeFilter]
  );

  const totals = useMemo(() => ({
    value: inventory.reduce((s, r) => s + r.stockValue, 0),
    boxes: inventory.reduce((s, r) => s + r.totalBoxes, 0),
    damaged: inventory.reduce((s, r) => s + r.damagedTiles, 0),
    low: inventory.filter(r => r.status === 'LOW_STOCK' || r.status === 'OUT_OF_STOCK').length,
  }), [inventory]);

  return (
    <div className="space-y-6">
      {msg && (
        <div className={`p-3 rounded-xl text-center font-bold text-sm border ${msg.ok ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-rose-100 text-rose-700 border-rose-200'}`}>
          {msg.text}
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { icon: <Boxes size={20} />, label: 'Total Boxes / Units', value: totals.boxes.toLocaleString(), color: 'text-indigo-600 bg-indigo-100' },
          { icon: <Wallet size={20} />, label: 'Stock Value (at cost)', value: money(totals.value), color: 'text-emerald-600 bg-emerald-100' },
          { icon: <AlertTriangle size={20} />, label: 'Low / Out of Stock', value: String(totals.low), color: 'text-amber-600 bg-amber-100' },
          { icon: <AlertTriangle size={20} />, label: 'Damaged Tiles', value: totals.damaged.toLocaleString(), color: 'text-rose-600 bg-rose-100' },
        ].map(c => (
          <div key={c.label} className="bg-white/60 backdrop-blur-xl rounded-2xl p-4 border border-white/60 shadow-sm">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${c.color}`}>{c.icon}</div>
            <p className="text-xs font-bold text-slate-500">{c.label}</p>
            <p className="text-xl font-extrabold text-slate-800">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 bg-white/40 p-3 rounded-2xl border border-white/50">
        <div className="flex bg-white/60 p-1 rounded-xl border border-white">
          {(['ALL', 'BOXED', 'CUSTOMIZED', 'IMPORTED'] as const).map(t => (
            <button key={t} onClick={() => setTypeFilter(t)} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${typeFilter === t ? 'bg-emerald-500 text-white shadow' : 'text-slate-500 hover:text-slate-700'}`}>
              {t === 'ALL' ? 'All' : t.charAt(0) + t.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <button onClick={() => setShowMovements(v => !v)} className="px-4 py-2 rounded-xl bg-white text-slate-600 font-bold text-sm border border-slate-200 hover:bg-slate-50 flex items-center gap-2">
          <History size={16} /> Movement Log
        </button>
        <button onClick={() => { setShowStockIn(v => !v); }} className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold text-sm shadow-md flex items-center gap-2 active:scale-95">
          <PackagePlus size={16} /> Stock In
        </button>
      </div>

      {showStockIn && (
        <StockInForm
          inventory={inventory}
          warehouses={warehouses}
          onDone={async (productId) => { setShowStockIn(false); await afterChange('Stock added successfully ✔', productId); }}
          onError={(t) => flash(false, t)}
          onWarehouseAdded={refresh}
        />
      )}

      {/* Inventory table */}
      <div className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 shadow-xl shadow-emerald-100/40 overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-slate-500 italic text-sm">No products found. Add tiles in “Manage Catalog” first, then use Stock In.</p>
        ) : filtered.map(row => (
          <div key={row.id} className="border-b border-white/70 last:border-b-0">
            <button onClick={() => toggleExpand(row.id)} className="w-full text-left p-4 flex flex-wrap items-center gap-3 hover:bg-white/50 transition-colors">
              <div className="flex-1 min-w-[180px]">
                <p className="font-bold text-slate-800 leading-tight">{row.name}</p>
                <p className="text-xs text-slate-500 font-semibold">
                  {row.tileType}{row.originCountry ? ` · ${row.originCountry}` : ''}{row.sku ? ` · ${row.sku}` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="font-extrabold text-slate-800">
                  {row.totalBoxes} <span className="text-xs font-bold text-slate-500">{UNIT_LABEL[row.pricingMode]}</span>
                  {row.looseTiles > 0 && <span className="text-xs font-bold text-slate-500"> + {row.looseTiles} loose</span>}
                </p>
                <p className="text-[11px] text-slate-500 font-semibold">
                  {row.reservedBoxes > 0 && `Reserved ${row.reservedBoxes} · `}{row.damagedTiles > 0 && `Damaged ${row.damagedTiles} · `}{money(row.stockValue)}
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-[11px] font-bold ${STATUS_STYLE[row.status]}`}>{STATUS_LABEL[row.status]}</span>
              {expanded === row.id ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
            </button>

            {expanded === row.id && (
              <div className="px-4 pb-4 space-y-3">
                {batches.length === 0 ? (
                  <p className="text-sm text-slate-500 italic">No batches yet — use “Stock In” to receive stock.</p>
                ) : batches.map(b => (
                  <div key={b.id} className="bg-white/70 rounded-2xl p-3 border border-white shadow-sm">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <span className="font-bold text-slate-700">Batch {b.batchCode || '—'}{b.shadeNo ? ` · Shade ${b.shadeNo}` : ''}{b.caliber ? ` · Cal ${b.caliber}` : ''}</span>
                      <span className="text-slate-500 flex items-center gap-1"><WarehouseIcon size={13} />{b.warehouseName || '—'}</span>
                      {b.containerNo && <span className="text-slate-500">Container {b.containerNo}</span>}
                      <span className="ml-auto font-bold text-slate-800">{b.boxesAvailable} boxes{b.looseTiles ? ` + ${b.looseTiles} loose` : ''}</span>
                    </div>
                    <p className="text-xs text-slate-500 font-semibold mt-1">
                      Landed cost {money(b.landedCostPerUnit)}/unit · Reserved {b.reservedBoxes} · Damaged {b.damagedTiles}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {([['breakage', 'Log Breakage'], ['adjust', 'Adjust / Return'], ['reserve', 'Reserve'], ['release', 'Release'], ['transfer', 'Transfer']] as const).map(([k, label]) => (
                        <button key={k} onClick={() => setBatchAction({ kind: k, batch: b })} className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${batchAction?.batch.id === b.id && batchAction.kind === k ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                    {batchAction?.batch.id === b.id && (
                      <BatchActionForm
                        action={batchAction}
                        warehouses={warehouses}
                        onDone={(t) => afterChange(t, row.id)}
                        onError={(t) => flash(false, t)}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {showMovements && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="bg-white/60 backdrop-blur-xl rounded-3xl border border-white/60 p-4 shadow-sm">
          <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2"><History size={18} /> Recent Stock Movements</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="py-2 pr-3">Date</th><th className="pr-3">Product</th><th className="pr-3">Type</th>
                  <th className="pr-3">Boxes</th><th className="pr-3">Tiles</th><th className="pr-3">Batch</th><th>Note</th>
                </tr>
              </thead>
              <tbody>
                {movements.map(m => (
                  <tr key={m.id} className="border-t border-white/80 text-slate-700">
                    <td className="py-2 pr-3 whitespace-nowrap">{new Date(m.createdAt).toLocaleString()}</td>
                    <td className="pr-3 font-semibold">{m.productName || '—'}</td>
                    <td className="pr-3 font-bold">{m.type}</td>
                    <td className={`pr-3 font-bold ${m.boxesDelta < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{m.boxesDelta > 0 ? '+' : ''}{m.boxesDelta}</td>
                    <td className="pr-3">{m.tilesDelta || ''}</td>
                    <td className="pr-3">{m.batchCode || ''}{m.shadeNo ? `/${m.shadeNo}` : ''}</td>
                    <td>{m.note || ''}</td>
                  </tr>
                ))}
                {movements.length === 0 && <tr><td colSpan={7} className="py-4 text-center italic text-slate-500">No movements recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stock In form (purchase / container arrival) with live landed-cost preview
// ---------------------------------------------------------------------------
function StockInForm({ inventory, warehouses, onDone, onError, onWarehouseAdded }: {
  inventory: InventoryRow[];
  warehouses: Warehouse[];
  onDone: (productId: string) => void;
  onError: (msg: string) => void;
  onWarehouseAdded: () => void;
}) {
  const [productId, setProductId] = useState('');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || '');
  useEffect(() => {
    if (!warehouseId && warehouses.length > 0) setWarehouseId(warehouses[0].id);
  }, [warehouses, warehouseId]);
  const [f, setF] = useState({
    batchCode: '', shadeNo: '', caliber: '', containerNo: '', supplierName: '',
    boxes: '', looseTiles: '', unitPrice: '', exchangeRate: '1', freight: '', customs: '', clearing: '', otherCosts: '', note: '',
  });
  const [newWh, setNewWh] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const handleSelectProduct = (id: string) => {
    setProductId(id);
    const p = inventory.find(x => x.id === id);
    if (p) {
      setF(prev => ({
        ...prev,
        unitPrice: p.purchaseCost > 0 ? String(p.purchaseCost) : '',
        exchangeRate: '1',
      }));
    }
  };

  const product = inventory.find(p => p.id === productId);
  const boxes = Number(f.boxes) || 0;
  const extras = (Number(f.freight) || 0) + (Number(f.customs) || 0) + (Number(f.clearing) || 0) + (Number(f.otherCosts) || 0);
  const landed = Number(f.unitPrice) > 0 && boxes > 0
    ? (Number(f.unitPrice) * (Number(f.exchangeRate) || 1) * boxes + extras) / boxes
    : null;
  const isImported = product?.tileType === 'IMPORTED';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId) return onError('Select a product first');
    try {
      await api('POST', '/stock/in', {
        productId, warehouseId,
        ...f,
        boxes: Number(f.boxes) || 0,
        looseTiles: Number(f.looseTiles) || 0,
        unitPrice: Number(f.unitPrice) || 0,
        exchangeRate: Number(f.exchangeRate) || 1,
        freight: Number(f.freight) || 0, customs: Number(f.customs) || 0,
        clearing: Number(f.clearing) || 0, otherCosts: Number(f.otherCosts) || 0,
      });
      onDone(productId);
    } catch (err: any) {
      onError(err.message);
    }
  };

  const addWarehouse = async () => {
    if (!newWh.trim()) return;
    try {
      const r = await api<{ id: string }>('POST', '/warehouses', { name: newWh.trim() });
      setNewWh('');
      await onWarehouseAdded();
      setWarehouseId(r.id);
    } catch (err: any) {
      onError(err.message);
    }
  };

  return (
    <motion.form onSubmit={submit} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="bg-white/70 backdrop-blur-xl rounded-3xl border border-white/60 p-5 shadow-lg space-y-4">
      <h3 className="font-bold text-slate-800 flex items-center gap-2"><PackagePlus size={18} className="text-emerald-600" /> Receive Stock (Purchase / Container)</h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Product *</label>
          <select required value={productId} onChange={e => handleSelectProduct(e.target.value)} className={inputCls}>
            <option value="">Select tile…</option>
            {inventory.map(p => <option key={p.id} value={p.id}>{p.name} ({p.tileType})</option>)}
          </select>
          {product && (
            <div className="mt-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex flex-wrap gap-x-3 gap-y-1">
              <span>Catalog Cost: <b>{product.purchaseCost > 0 ? money(product.purchaseCost) : 'Not set'}</b></span>
              <span>Selling: <b>{money(product.boxPrice)}</b></span>
              {product.pricingMode === 'PER_BOX' && <span><b>{product.tilesPerBox}</b> tiles/box</span>}
              {product.originCountry && <span>Origin: <b>{product.originCountry}</b></span>}
            </div>
          )}
        </div>
        <div>
          <label className={labelCls}>Godown / Warehouse</label>
          <div className="flex gap-2">
            <select value={warehouseId} onChange={e => setWarehouseId(e.target.value)} className={inputCls}>
              {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="flex gap-2 mt-2">
            <input value={newWh} onChange={e => setNewWh(e.target.value)} placeholder="New godown name" className={inputCls} />
            <button type="button" onClick={addWarehouse} className="px-3 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200 whitespace-nowrap">+ Add</button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label className={labelCls}>Batch Code</label><input value={f.batchCode} onChange={set('batchCode')} className={inputCls} placeholder="A-104" /></div>
        <div><label className={labelCls}>Shade / Tone</label><input value={f.shadeNo} onChange={set('shadeNo')} className={inputCls} placeholder="02" /></div>
        <div><label className={labelCls}>Caliber</label><input value={f.caliber} onChange={set('caliber')} className={inputCls} placeholder="e.g. 59.5" /></div>
        <div><label className={labelCls}>Supplier</label><input value={f.supplierName} onChange={set('supplierName')} className={inputCls} /></div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label className={labelCls}>Boxes / Units *</label><input type="number" min="0" value={f.boxes} onChange={set('boxes')} className={inputCls} placeholder="0" /></div>
        <div><label className={labelCls}>Loose Tiles</label><input type="number" min="0" value={f.looseTiles} onChange={set('looseTiles')} className={inputCls} placeholder="0" /></div>
        <div className="col-span-2"><label className={labelCls}>Container / Lot No</label><input value={f.containerNo} onChange={set('containerNo')} className={inputCls} /></div>
      </div>

      <div className="bg-slate-50/80 rounded-2xl p-3 border border-slate-200 space-y-3">
        <p className="text-xs font-extrabold text-slate-600">
          Landed Cost {isImported ? '(Import: foreign price × exchange rate + costs)' : '(optional)'}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div><label className={labelCls}>Unit Price {isImported ? '(USD/EUR…)' : '(PKR)'}</label><input type="number" step="any" min="0" value={f.unitPrice} onChange={set('unitPrice')} className={inputCls} /></div>
          <div><label className={labelCls}>Exchange Rate → PKR</label><input type="number" step="any" min="0" value={f.exchangeRate} onChange={set('exchangeRate')} className={inputCls} /></div>
          <div><label className={labelCls}>Freight (total)</label><input type="number" step="any" min="0" value={f.freight} onChange={set('freight')} className={inputCls} /></div>
          <div><label className={labelCls}>Customs & Duty (total)</label><input type="number" step="any" min="0" value={f.customs} onChange={set('customs')} className={inputCls} /></div>
          <div><label className={labelCls}>Clearing / Transport</label><input type="number" step="any" min="0" value={f.clearing} onChange={set('clearing')} className={inputCls} /></div>
          <div><label className={labelCls}>Other Costs</label><input type="number" step="any" min="0" value={f.otherCosts} onChange={set('otherCosts')} className={inputCls} /></div>
        </div>
        {landed !== null && (
          <p className="text-sm font-extrabold text-emerald-700">
            True landed cost: {money(landed)} / unit
            {product && product.boxPrice > 0 && (
              <span className="text-slate-600 font-bold"> · margin {Math.round(((product.boxPrice - landed) / product.boxPrice) * 100)}% vs selling price {money(product.boxPrice)}</span>
            )}
          </p>
        )}
      </div>

      <div><label className={labelCls}>Note</label><input value={f.note} onChange={set('note')} className={inputCls} placeholder="Optional" /></div>

      <button type="submit" className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl font-bold shadow-md active:scale-95">Add to Stock</button>
    </motion.form>
  );
}

// ---------------------------------------------------------------------------
// Per-batch actions: breakage, adjust/return, reserve/release, transfer
// ---------------------------------------------------------------------------
function BatchActionForm({ action, warehouses, onDone, onError }: {
  action: NonNullable<BatchAction>;
  warehouses: Warehouse[];
  onDone: (text: string) => void;
  onError: (msg: string) => void;
}) {
  const { kind, batch } = action;
  const [boxes, setBoxes] = useState('');
  const [tiles, setTiles] = useState('');
  const [note, setNote] = useState('');
  const [sign, setSign] = useState<'RETURN' | 'ADJUST_ADD' | 'ADJUST_SUB'>('RETURN');
  const [toWh, setToWh] = useState(warehouses.find(w => w.id !== batch.warehouseId)?.id || '');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = Number(boxes) || 0;
    const t = Number(tiles) || 0;
    try {
      if (kind === 'breakage') {
        await api('POST', '/stock/breakage', { batchId: batch.id, boxes: b, tiles: t, note });
        onDone('Breakage logged ✔');
      } else if (kind === 'adjust') {
        const mult = sign === 'ADJUST_SUB' ? -1 : 1;
        await api('POST', '/stock/adjust', {
          batchId: batch.id, type: sign === 'RETURN' ? 'RETURN' : 'ADJUST',
          boxesDelta: b * mult, tilesDelta: t * mult, note,
        });
        onDone('Stock adjusted ✔');
      } else if (kind === 'reserve' || kind === 'release') {
        await api('POST', '/stock/reserve', { batchId: batch.id, boxes: b, release: kind === 'release', note });
        onDone(kind === 'reserve' ? 'Boxes reserved ✔' : 'Reservation released ✔');
      } else {
        await api('POST', '/stock/transfer', { batchId: batch.id, toWarehouseId: toWh, boxes: b, note });
        onDone('Transfer complete ✔');
      }
    } catch (err: any) {
      onError(err.message);
    }
  };

  const showTiles = kind === 'breakage' || kind === 'adjust';

  return (
    <form onSubmit={submit} className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
      {kind === 'adjust' && (
        <div className="col-span-2 sm:col-span-5">
          <select value={sign} onChange={e => setSign(e.target.value as typeof sign)} className={inputCls}>
            <option value="RETURN">Customer return (add back)</option>
            <option value="ADJUST_ADD">Stock correction: add</option>
            <option value="ADJUST_SUB">Stock correction: remove</option>
          </select>
        </div>
      )}
      {kind === 'transfer' && (
        <div className="col-span-2">
          <label className={labelCls}>To godown</label>
          <select required value={toWh} onChange={e => setToWh(e.target.value)} className={inputCls}>
            <option value="">Select…</option>
            {warehouses.filter(w => w.id !== batch.warehouseId).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
      )}
      <div><label className={labelCls}>Boxes</label><input type="number" min="0" step="any" value={boxes} onChange={e => setBoxes(e.target.value)} className={inputCls} placeholder="0" /></div>
      {showTiles && <div><label className={labelCls}>Tiles</label><input type="number" min="0" value={tiles} onChange={e => setTiles(e.target.value)} className={inputCls} placeholder="0" /></div>}
      <div className={showTiles ? '' : 'col-span-2'}><label className={labelCls}>Note</label><input value={note} onChange={e => setNote(e.target.value)} className={inputCls} placeholder="Reason" /></div>
      <button type="submit" className="py-2.5 rounded-xl bg-emerald-500 text-white font-bold text-sm active:scale-95">Confirm</button>
    </form>
  );
}
