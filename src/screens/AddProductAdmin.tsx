import React, { useState, useEffect } from 'react';
import { useTileContext } from '../context/TileContext';
import { PlusCircle, Image as ImageIcon, Trash2, Edit2, Check, X, QrCode, LogOut, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MeasurementUnit, TileType, PricingMode, Product, AuthUser } from '../tileModuleTypes';
import { convertToMM, convertFromMM, formatUnit } from '../utils/conversions';
import AdminCounterCalc from './AdminCounterCalc';
import InventoryManager from './InventoryManager';
import QuotesManager from './QuotesManager';
import POSTerminal from './POSTerminal';
import SalesManager from './SalesManager';
import FinanceManager from './FinanceManager';
import TeamB2BManager from './TeamB2BManager';
import B2BDealerPortal from './B2BDealerPortal';
import { printProductQrLabels } from '../utils/qrPrint';
import { authHeaders, clearAuthSession, getAuthUser, getToken, setAuthSession } from '../utils/authFetch';

import { API_URL } from '../utils/api';

type AdminTab = 'pos' | 'sales' | 'finance' | 'catalog' | 'counter' | 'inventory' | 'quotes' | 'team';

export default function AddProductAdmin() {
  const { addProduct, updateProduct, deleteProduct, products, preferredUnit, banners, addBanner, updateBanner, deleteBanner, settings } = useTileContext();

  const [activeSubTab, setActiveSubTab] = useState<AdminTab>('pos');
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => getAuthUser());
  const isAuthenticated = !!authUser;
  const [usernameInput, setUsernameInput] = useState('admin');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Verify saved session on mount
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    fetch(`${API_URL}/auth/me`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) {
          setAuthUser(d.user);
          if (d.user.role === 'GODOWN_MANAGER') setActiveSubTab('inventory');
        } else {
          clearAuthSession();
          setAuthUser(null);
        }
      })
      .catch(() => {});
  }, []);

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<MeasurementUnit>(preferredUnit);
  const [tileWidth, setTileWidth] = useState<number | ''>('');
  const [tileHeight, setTileHeight] = useState<number | ''>('');
  const [tilesPerBox, setTilesPerBox] = useState<number | ''>('');
  const [boxPrice, setBoxPrice] = useState<number | ''>('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [category, setCategory] = useState<string>('Bathroom');
  const [tileType, setTileType] = useState<TileType>('BOXED');
  const [pricingMode, setPricingMode] = useState<PricingMode>('PER_BOX');
  const [sku, setSku] = useState('');
  const [brandName, setBrandName] = useState('');
  const [originCountry, setOriginCountry] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState<number | ''>('');
  const [purchaseCost, setPurchaseCost] = useState<number | ''>('');
  const [wholesalePrice, setWholesalePrice] = useState<number | ''>('');
  const [lowStockThreshold, setLowStockThreshold] = useState<number | ''>(10);

  const isBoxPricing = pricingMode === 'PER_BOX';

  // Cost fields (purchaseCost, wholesalePrice) are stripped from the public catalog; load them for admins
  const [adminCosts, setAdminCosts] = useState<Record<string, { purchaseCost?: number; wholesalePrice?: number }>>({});
  useEffect(() => {
    if (!isAuthenticated || authUser?.role === 'B2B_DEALER') return;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${API_URL}/products`, { headers: authHeaders() });
        if (!r.ok) return;
        const list: Product[] = await r.json();
        setAdminCosts(Object.fromEntries(list.map(p => [p.id, { purchaseCost: p.purchaseCost, wholesalePrice: p.wholesalePrice }])));
      } catch (e) { console.error(e); }
    }, 400);
    return () => clearTimeout(t);
  }, [isAuthenticated, authUser?.role, products]);
  const pricingLabel: Record<PricingMode, string> = {
    PER_BOX: 'Box', PER_SQFT: 'Sq.Ft', PER_SQM: 'Sq.M', PER_RUNNING_FT: 'Running Ft', PER_PIECE: 'Piece',
  };

  const handleTileTypeChange = (t: TileType) => {
    setTileType(t);
    if (t === 'CUSTOMIZED' && pricingMode === 'PER_BOX') setPricingMode('PER_SQFT');
    if (t !== 'CUSTOMIZED') setPricingMode('PER_BOX');
  };

  // Banner State
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  
  const [successMsg, setSuccessMsg] = useState('');

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleBannerImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setBannerImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const startEditing = (pId: string) => {
    const p0 = products.find(prod => prod.id === pId);
    if (!p0) return;
    // Public catalog data omits cost fields; merge them from the admin-only list
    const p = { ...p0, ...(adminCosts[pId] || {}) };
    setEditingId(p.id);
    setName(p.name);
    setUnit(preferredUnit);
    setTileWidth(convertFromMM(p.tileWidth, preferredUnit));
    setTileHeight(convertFromMM(p.tileHeight, preferredUnit));
    setTilesPerBox(p.tilesPerBox);
    setBoxPrice(p.boxPrice);
    setImageUrl(p.imageUrl || '');
    setCategory(p.category || 'Bathroom');
    setTileType(p.tileType || 'BOXED');
    setPricingMode(p.pricingMode || 'PER_BOX');
    setSku(p.sku || '');
    setBrandName(p.brandName || '');
    setOriginCountry(p.originCountry || '');
    setLeadTimeDays(p.leadTimeDays || '');
    setPurchaseCost(p.purchaseCost || '');
    setWholesalePrice(p.wholesalePrice || '');
    setLowStockThreshold(p.lowStockThreshold ?? 10);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setName('');
    setTileWidth('');
    setTileHeight('');
    setTilesPerBox('');
    setBoxPrice('');
    setImageUrl('');
    setCategory('Bathroom');
    setTileType('BOXED');
    setPricingMode('PER_BOX');
    setSku('');
    setBrandName('');
    setOriginCountry('');
    setLeadTimeDays('');
    setPurchaseCost('');
    setWholesalePrice('');
    setLowStockThreshold(10);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !tileWidth || !tileHeight || !boxPrice) return;
    if (isBoxPricing && !tilesPerBox) return;

    const pData = {
      name,
      tileWidth: convertToMM(Number(tileWidth), unit),
      tileHeight: convertToMM(Number(tileHeight), unit),
      tilesPerBox: isBoxPricing ? Number(tilesPerBox) : 1,
      boxPrice: Number(boxPrice),
      imageUrl,
      category,
      tileType,
      pricingMode,
      sku,
      brandName,
      originCountry: tileType === 'IMPORTED' ? originCountry : '',
      leadTimeDays: tileType === 'CUSTOMIZED' ? Number(leadTimeDays) || 0 : 0,
      purchaseCost: Number(purchaseCost) || 0,
      wholesalePrice: Number(wholesalePrice) || 0,
      lowStockThreshold: Number(lowStockThreshold) || 0,
    };

    if (editingId) {
      updateProduct(editingId, pData);
      setSuccessMsg('Product updated successfully! ✨');
    } else {
      addProduct(pData);
      setSuccessMsg('Product added successfully! ✨');
    }

    cancelEditing();
    
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const startEditingBanner = (bId: string) => {
    const b = banners.find(ban => ban.id === bId);
    if (!b) return;
    setEditingBannerId(b.id);
    setBannerTitle(b.title);
    setBannerSubtitle(b.subtitle);
    setBannerImage(b.image);
    // scroll down to banner section
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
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
      bgColor: 'from-fuchsia-600 to-pink-600'
    };

    if (editingBannerId) {
      updateBanner(editingBannerId, bannerData);
      setSuccessMsg('Banner updated successfully! ✨');
    } else {
      addBanner(bannerData);
      setSuccessMsg('Banner added successfully! ✨');
    }
    
    cancelEditingBanner();
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const r = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Login failed');
      setAuthSession(d.token, d.user);
      setAuthUser(d.user);
      setPasswordInput('');
      if (d.user.role === 'GODOWN_MANAGER') setActiveSubTab('inventory');
      else if (d.user.role === 'CASHIER' || d.user.role === 'OWNER') setActiveSubTab('pos');
    } catch (err: any) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setAuthUser(null);
    setPasswordInput('');
  };

  const authGate = (
    <div className="bg-white/60 backdrop-blur-xl rounded-3xl p-8 shadow-xl shadow-fuchsia-100/50 border border-white/60 max-w-sm mx-auto text-center mt-10">
      <div className="w-12 h-12 rounded-2xl bg-fuchsia-100 text-fuchsia-600 flex items-center justify-center mx-auto mb-3"><ShieldCheck size={26} /></div>
      <h2 className="text-xl font-bold text-slate-800 mb-1">Staff &amp; Dealer Login</h2>
      <p className="text-xs text-slate-500 mb-5">Sign in with your Owner, Cashier, Godown, or B2B Dealer account.</p>
      <form onSubmit={handleAuth} className="space-y-3 text-left">
        <input
          type="text"
          value={usernameInput}
          onChange={e => setUsernameInput(e.target.value)}
          placeholder="Username"
          required
          className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/60 focus:bg-white focus:border-fuchsia-400 outline-none font-bold text-slate-700"
        />
        <input
          type="password"
          value={passwordInput}
          onChange={e => setPasswordInput(e.target.value)}
          placeholder="Password"
          required
          className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/60 focus:bg-white focus:border-fuchsia-400 outline-none font-bold text-slate-700"
        />
        {authError && <p className="text-xs text-rose-500 font-bold text-center">{authError}</p>}
        <button type="submit" disabled={authLoading} className="w-full py-3 bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white rounded-xl font-bold shadow-lg hover:shadow-xl transition-all active:scale-95 disabled:opacity-60">
          {authLoading ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
      <p className="text-[11px] text-slate-400 mt-4 font-semibold">Default Owner: <code>admin</code> / <code>admin123</code></p>
    </div>
  );

  const role = authUser?.role;
  const canSee = (tab: AdminTab) => {
    if (tab === 'counter') return true;
    if (!role) return false;
    if (role === 'OWNER') return true;
    if (role === 'CASHIER') return ['pos', 'sales', 'quotes', 'counter'].includes(tab);
    if (role === 'GODOWN_MANAGER') return ['inventory', 'counter'].includes(tab);
    return false;
  };

  return (
    <div className="space-y-6 pb-10 max-w-6xl mx-auto">
      
      {/* Admin Header & SubTabs */}
      <div className="flex flex-col gap-4 bg-white/40 p-4 rounded-3xl backdrop-blur-md shadow-sm border border-white/50">
        <div className="flex flex-wrap items-center justify-between gap-2 px-2">
          <h1 className="text-2xl font-extrabold bg-gradient-to-br from-fuchsia-600 to-pink-600 bg-clip-text text-transparent">
            {role === 'B2B_DEALER' ? 'Dealer Portal' : 'Admin & ERP Dashboard'}
          </h1>
          {authUser && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-white/80 text-slate-700 border border-white shadow-sm">
                {authUser.name} · <span className="text-fuchsia-600">{authUser.role.replace('_', ' ')}</span>
              </span>
              <button onClick={handleLogout} className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-bold text-xs flex items-center gap-1">
                <LogOut size={14} /> Logout
              </button>
            </div>
          )}
        </div>
        {role !== 'B2B_DEALER' && (
          <div className="flex flex-wrap gap-1 bg-white/60 p-1 rounded-2xl shadow-inner border border-white">
            {canSee('pos') && (
              <button onClick={() => setActiveSubTab('pos')} className={`flex-1 min-w-[90px] py-2.5 px-2 rounded-xl font-bold text-sm transition-all ${activeSubTab === 'pos' ? 'bg-white text-violet-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>POS Checkout</button>
            )}
            {canSee('sales') && (
              <button onClick={() => setActiveSubTab('sales')} className={`flex-1 min-w-[90px] py-2.5 px-2 rounded-xl font-bold text-sm transition-all ${activeSubTab === 'sales' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Sales &amp; Orders</button>
            )}
            {canSee('finance') && (
              <button onClick={() => setActiveSubTab('finance')} className={`flex-1 min-w-[90px] py-2.5 px-2 rounded-xl font-bold text-sm transition-all ${activeSubTab === 'finance' ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Accounts &amp; P&amp;L</button>
            )}
            {canSee('catalog') && (
              <button onClick={() => setActiveSubTab('catalog')} className={`flex-1 min-w-[90px] py-2.5 px-2 rounded-xl font-bold text-sm transition-all ${activeSubTab === 'catalog' ? 'bg-white text-fuchsia-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Manage Catalog</button>
            )}
            {canSee('inventory') && (
              <button onClick={() => setActiveSubTab('inventory')} className={`flex-1 min-w-[90px] py-2.5 px-2 rounded-xl font-bold text-sm transition-all ${activeSubTab === 'inventory' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Inventory</button>
            )}
            {canSee('quotes') && (
              <button onClick={() => setActiveSubTab('quotes')} className={`flex-1 min-w-[90px] py-2.5 px-2 rounded-xl font-bold text-sm transition-all ${activeSubTab === 'quotes' ? 'bg-white text-sky-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Quotes &amp; Shop</button>
            )}
            {canSee('team') && (
              <button onClick={() => setActiveSubTab('team')} className={`flex-1 min-w-[90px] py-2.5 px-2 rounded-xl font-bold text-sm transition-all ${activeSubTab === 'team' ? 'bg-white text-purple-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Team &amp; B2B</button>
            )}
            <button onClick={() => setActiveSubTab('counter')} className={`flex-1 min-w-[90px] py-2.5 px-2 rounded-xl font-bold text-sm transition-all ${activeSubTab === 'counter' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Counter Quote</button>
          </div>
        )}
      </div>

      {role === 'B2B_DEALER' ? (
        <B2BDealerPortal />
      ) : (
      <AnimatePresence mode="wait">
        {activeSubTab === 'catalog' ? (
          <motion.div 
            key="catalog"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="space-y-8"
          >
            {!isAuthenticated ? authGate : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-5 bg-white/60 backdrop-blur-xl rounded-3xl p-6 shadow-xl shadow-fuchsia-100/50 border border-white/60 relative overflow-hidden lg:sticky lg:top-24">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-fuchsia-200/40 rounded-full blur-3xl pointer-events-none" />
              
              <div className="flex justify-between items-center mb-6 relative z-10">
                <h2 className="text-xl font-bold text-slate-800">
                  {editingId ? 'Edit Product' : 'Add New Tile'}
                </h2>
                {editingId && (
                  <button onClick={cancelEditing} className="text-xs bg-slate-200 text-slate-600 px-3 py-1.5 rounded-lg font-bold hover:bg-slate-300 transition-colors">
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-5 relative z-10">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Tile Variety Name</label>
                    <input required type="text" value={name} onChange={e => setName(e.target.value)} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-300 focus:border-fuchsia-500 focus:ring-4 focus:ring-fuchsia-500/20 outline-none transition-all placeholder:text-slate-400 text-slate-800 font-medium shadow-sm" placeholder="e.g. Ocean Blue Ceramic" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Category</label>
                    <select value={category} onChange={e => setCategory(e.target.value)} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-300 focus:border-fuchsia-500 focus:ring-4 focus:ring-fuchsia-500/20 outline-none transition-all text-slate-800 font-medium shadow-sm cursor-pointer">
                      <option value="Bathroom">Bathroom</option>
                      <option value="Bedroom">Bedroom</option>
                      <option value="Kitchen">Kitchen</option>
                      <option value="Floor">Floor</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Tile Type</label>
                  <div className="flex gap-2 bg-slate-50 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
                    {([['BOXED', 'Boxed'], ['CUSTOMIZED', 'Customized'], ['IMPORTED', 'Imported']] as [TileType, string][]).map(([t, label]) => (
                      <button type="button" key={t} onClick={() => handleTileTypeChange(t)} className={`flex-1 py-2 rounded-xl text-sm font-bold transition-all ${tileType === t ? 'bg-fuchsia-500 text-white shadow-md' : 'text-slate-500 hover:bg-white hover:shadow-sm'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">SKU / Design Code</label>
                    <input type="text" value={sku} onChange={e => setSku(e.target.value)} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium shadow-sm" placeholder="e.g. FT-6001" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Brand</label>
                    <input type="text" value={brandName} onChange={e => setBrandName(e.target.value)} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium shadow-sm" placeholder="e.g. Master" />
                  </div>
                </div>

                {tileType === 'IMPORTED' && (
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Origin Country</label>
                    <select value={originCountry} onChange={e => setOriginCountry(e.target.value)} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium shadow-sm cursor-pointer">
                      <option value="">Select origin…</option>
                      {['Spain', 'Italy', 'Iran', 'China', 'Turkey', 'India', 'Brazil', 'Other'].map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                )}

                {tileType === 'CUSTOMIZED' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Pricing Mode</label>
                      <select value={pricingMode} onChange={e => setPricingMode(e.target.value as PricingMode)} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium shadow-sm cursor-pointer">
                        <option value="PER_SQFT">Per Sq.Ft</option>
                        <option value="PER_SQM">Per Sq.M</option>
                        <option value="PER_RUNNING_FT">Per Running Ft</option>
                        <option value="PER_PIECE">Per Piece</option>
                        <option value="PER_BOX">Per Box</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Lead Time (days)</label>
                      <input type="number" min="0" value={leadTimeDays} onChange={e => setLeadTimeDays(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium shadow-sm" placeholder="e.g. 7" />
                    </div>
                  </div>
                )}

                <div>
                   <label className="block text-sm font-bold text-slate-700 mb-2">Input Unit</label>
                   <div className="flex gap-2 bg-slate-50 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
                      {(['mm', 'cm', 'inches', 'feet'] as MeasurementUnit[]).map(u => (
                        <button type="button" key={u} onClick={() => setUnit(u)} className={`flex-1 py-2 rounded-xl text-sm font-bold capitalize transition-all ${unit === u ? 'bg-fuchsia-500 text-white shadow-md' : 'text-slate-500 hover:bg-white hover:shadow-sm'}`}>
                          {u}
                        </button>
                      ))}
                   </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Width ({unit})</label>
                    <input required type="number" step="any" value={tileWidth} onChange={e => setTileWidth(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-300 focus:border-fuchsia-500 focus:ring-4 focus:ring-fuchsia-500/20 outline-none transition-all placeholder:text-slate-400 text-slate-800 font-medium shadow-sm" placeholder="0" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Height ({unit})</label>
                    <input required type="number" step="any" value={tileHeight} onChange={e => setTileHeight(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-300 focus:border-fuchsia-500 focus:ring-4 focus:ring-fuchsia-500/20 outline-none transition-all placeholder:text-slate-400 text-slate-800 font-medium shadow-sm" placeholder="0" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {isBoxPricing && (
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Tiles per Box</label>
                      <input required type="number" value={tilesPerBox} onChange={e => setTilesPerBox(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-300 focus:border-fuchsia-500 focus:ring-4 focus:ring-fuchsia-500/20 outline-none transition-all placeholder:text-slate-400 text-slate-800 font-medium shadow-sm" placeholder="e.g. 4" />
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Selling Price / {pricingLabel[pricingMode]} (PKR)</label>
                    <input required type="number" step="0.01" value={boxPrice} onChange={e => setBoxPrice(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white hover:border-slate-300 focus:border-fuchsia-500 focus:ring-4 focus:ring-fuchsia-500/20 outline-none transition-all placeholder:text-slate-400 text-slate-800 font-medium shadow-sm" placeholder="e.g. 4500" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Purchase Cost / {pricingLabel[pricingMode]}</label>
                    <input type="number" step="0.01" value={purchaseCost} onChange={e => setPurchaseCost(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium shadow-sm" placeholder="Private" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Wholesale / B2B Rate</label>
                    <input type="number" step="0.01" value={wholesalePrice} onChange={e => setWholesalePrice(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium shadow-sm" placeholder="Dealer rate" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Low-Stock Alert At</label>
                    <input type="number" min="0" value={lowStockThreshold} onChange={e => setLowStockThreshold(e.target.value === '' ? '' : Number(e.target.value))} className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-fuchsia-500 outline-none font-medium shadow-sm" placeholder="10" />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Product Image</label>
                  <div className="flex items-center gap-4">
                    <label className="flex-1 cursor-pointer w-full flex items-center justify-center gap-2 px-4 py-4 rounded-2xl border-2 border-dashed border-fuchsia-300 bg-fuchsia-50/50 hover:bg-fuchsia-100/50 hover:border-fuchsia-400 transition-all text-fuchsia-700 font-bold">
                      <ImageIcon size={20} />
                      <span>{imageUrl ? 'Change Picture' : 'Upload Picture'}</span>
                      <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                    </label>
                    {imageUrl && (
                      <div className="h-16 w-16 rounded-xl overflow-hidden shadow-md border-2 border-white relative group">
                        <img src={imageUrl} alt="Preview" className="h-full w-full object-cover" />
                        <button type="button" onClick={() => setImageUrl('')} className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                           <X className="text-white" size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  className={`w-full py-4 mt-2 text-white rounded-2xl font-bold transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 flex items-center justify-center gap-2 active:scale-95 ${editingId ? 'bg-gradient-to-r from-blue-500 to-indigo-500 shadow-blue-500/30' : 'bg-gradient-to-r from-fuchsia-600 to-pink-600 shadow-fuchsia-500/30'}`}
                >
                  {editingId ? <><Check size={22} /> Update Catalog</> : <><PlusCircle size={22} /> Add to Catalog</>}
                </button>

                <AnimatePresence>
                  {successMsg && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <div className="bg-emerald-100 text-emerald-700 p-3 rounded-xl text-center font-bold text-sm border border-emerald-200 mt-4">
                        {successMsg}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </form>
            </div>

            {/* List of Products */}
            <div className="lg:col-span-7 mt-8 lg:mt-0">
              <h2 className="text-xl font-bold text-slate-800 mb-4 px-2">Existing Products ({products.length})</h2>
              <div className="space-y-3">
                {products.map((p, i) => (
                  <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} key={p.id} className="bg-white/60 p-3 rounded-2xl border border-white/80 shadow-sm flex flex-col gap-3 backdrop-blur-md">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        {p.imageUrl ? (
                           <img src={p.imageUrl} alt={p.name} className="h-12 w-12 object-cover rounded-xl border border-white shadow-sm" />
                        ) : (
                           <div className="h-12 w-12 bg-slate-200 rounded-xl flex items-center justify-center text-slate-400 text-[10px] font-bold">NO IMG</div>
                        )}
                        <div>
                          <p className="font-bold text-slate-700 leading-tight">{p.name} <span className="ml-1 align-middle text-[10px] px-2 py-0.5 rounded-full bg-fuchsia-100 text-fuchsia-700 font-bold">{p.tileType || 'BOXED'}{p.originCountry ? ` · ${p.originCountry}` : ''}</span></p>
                          <p className="text-slate-500 text-xs font-semibold">{formatUnit(p.tileWidth, preferredUnit)} x {formatUnit(p.tileHeight, preferredUnit)} • PKR {p.boxPrice}/{({ PER_BOX: 'box', PER_SQFT: 'sq.ft', PER_SQM: 'sq.m', PER_RUNNING_FT: 'running ft', PER_PIECE: 'piece' } as Record<string, string>)[p.pricingMode || 'PER_BOX']}</p>
                        </div>
                      </div>
                      
                      <div className="flex gap-2">
                        <button onClick={() => printProductQrLabels([p], settings.shopName, settings.publicUrl)} className="p-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-xl transition-colors" title="Print QR label">
                          <QrCode size={18} />
                        </button>
                        <button onClick={() => startEditing(p.id)} className="p-2 bg-blue-50 text-blue-600 hover:bg-blue-100 hover:text-blue-700 rounded-xl transition-colors">
                          <Edit2 size={18} />
                        </button>
                        <button onClick={() => deleteProduct(p.id)} className="p-2 bg-rose-50 text-rose-500 hover:bg-rose-100 hover:text-rose-600 rounded-xl transition-colors" title="Delete Product">
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
                {products.length === 0 && <p className="text-slate-500 text-sm px-2 italic">No products in catalog yet.</p>}
              </div>

              {/* Manage Banners */}
              <div className="mt-12 bg-white/60 backdrop-blur-xl rounded-3xl p-6 shadow-xl shadow-fuchsia-100/50 border border-white/60">
                <h2 className="text-xl font-bold text-slate-800 mb-6 px-2 flex items-center gap-2">
                  <ImageIcon size={24} className="text-fuchsia-500" /> Manage Hero Banners
                </h2>
                
                <form onSubmit={handleAddBanner} className="space-y-4 mb-8">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Title</label>
                      <input type="text" value={bannerTitle} onChange={e => setBannerTitle(e.target.value)} required className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/50 focus:bg-white focus:border-fuchsia-400 focus:ring-4 focus:ring-fuchsia-100 outline-none transition-all font-medium text-slate-700" placeholder="e.g. Summer Sale" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Subtitle</label>
                      <input type="text" value={bannerSubtitle} onChange={e => setBannerSubtitle(e.target.value)} required className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/50 focus:bg-white focus:border-fuchsia-400 focus:ring-4 focus:ring-fuchsia-100 outline-none transition-all font-medium text-slate-700" placeholder="e.g. Enjoy 20% off all floor tiles" />
                    </div>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Banner Image</label>
                    <div className="flex items-center gap-4">
                      {bannerImage ? (
                        <div className="relative">
                          <img src={bannerImage} alt="Preview" className="h-20 w-40 object-cover rounded-xl border-2 border-fuchsia-200" />
                          <button type="button" onClick={() => setBannerImage('')} className="absolute -top-2 -right-2 bg-rose-500 text-white rounded-full p-1 shadow-md hover:bg-rose-600"><X size={14}/></button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-center w-full sm:w-40 h-20 px-4 transition bg-white/50 border-2 border-white/80 border-dashed rounded-xl appearance-none cursor-pointer hover:border-fuchsia-400 hover:bg-fuchsia-50/50">
                            <span className="flex items-center space-x-2 text-slate-500 font-bold text-sm">
                                <ImageIcon size={20} className="text-fuchsia-400" />
                                <span>Upload</span>
                            </span>
                            <input type="file" name="banner_file_upload" className="hidden" accept="image/*" onChange={handleBannerImageChange} />
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <button type="submit" disabled={!bannerTitle || !bannerSubtitle || !bannerImage} className="flex-1 py-4 bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-500 hover:to-pink-500 disabled:from-slate-300 disabled:to-slate-400 disabled:cursor-not-allowed text-white rounded-2xl font-bold transition-all shadow-[0_8px_20px_rgba(217,70,239,0.3)] disabled:shadow-none hover:-translate-y-0.5 flex items-center justify-center gap-2">
                      {editingBannerId ? (
                        <><Check size={20} /> Update Banner</>
                      ) : (
                        <><PlusCircle size={20} /> Add New Banner</>
                      )}
                    </button>
                    {editingBannerId && (
                      <button type="button" onClick={cancelEditingBanner} className="px-6 py-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl font-bold transition-all">
                        Cancel
                      </button>
                    )}
                  </div>
                </form>

                <div className="space-y-4">
                  <h3 className="font-bold text-slate-700 px-2">Active Banners ({banners.length})</h3>
                  {banners.map((b, i) => (
                    <div key={b.id} className="bg-white/60 p-3 rounded-2xl border border-white/80 shadow-sm flex flex-col sm:flex-row gap-4 items-center backdrop-blur-md">
                      <img src={b.image} alt={b.title} className="w-full sm:w-32 h-20 object-cover rounded-xl shadow-sm border border-white shrink-0" />
                      <div className="flex-1 w-full text-center sm:text-left">
                        <p className="font-bold text-slate-800">{b.title}</p>
                        <p className="text-sm text-slate-500">{b.subtitle}</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => startEditingBanner(b.id)} className="p-3 bg-blue-50 text-blue-500 hover:bg-blue-100 hover:text-blue-600 rounded-xl transition-colors shrink-0">
                          <Edit2 size={20} />
                        </button>
                        <button onClick={() => deleteBanner(b.id)} className="p-3 bg-rose-50 text-rose-500 hover:bg-rose-100 hover:text-rose-600 rounded-xl transition-colors shrink-0">
                          <Trash2 size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {banners.length === 0 && <p className="text-slate-500 text-sm px-2 italic">No banners active. Shop header will be hidden.</p>}
                </div>
              </div>

            </div>
          </div>
        </>
      )}
          </motion.div>
        ) : activeSubTab === 'inventory' ? (
          <motion.div
            key="inventory"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            {isAuthenticated ? <InventoryManager /> : authGate}
          </motion.div>
        ) : activeSubTab === 'pos' ? (
          <motion.div
            key="pos"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            {isAuthenticated ? <POSTerminal /> : authGate}
          </motion.div>
        ) : activeSubTab === 'sales' ? (
          <motion.div
            key="sales"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            {isAuthenticated ? <SalesManager /> : authGate}
          </motion.div>
        ) : activeSubTab === 'finance' ? (
          <motion.div
            key="finance"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            {isAuthenticated ? <FinanceManager /> : authGate}
          </motion.div>
        ) : activeSubTab === 'quotes' ? (
          <motion.div
            key="quotes"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            {isAuthenticated ? <QuotesManager /> : authGate}
          </motion.div>
        ) : activeSubTab === 'team' ? (
          <motion.div
            key="team"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            {isAuthenticated ? <TeamB2BManager /> : authGate}
          </motion.div>
        ) : (
          <motion.div 
            key="counter"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            <AdminCounterCalc />
          </motion.div>
        )}
      </AnimatePresence>
      )}
    </div>
  );
}
