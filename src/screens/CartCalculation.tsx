import React, { useState, useMemo, useEffect } from 'react';
import { useTileContext } from '../context/TileContext';
import { Deduction, MeasurementUnit } from '../tileModuleTypes';
import { Trash2, Save, Plus, ShoppingCart, MessageCircle, Send, Printer } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { convertToMM, formatUnit, generateId } from '../utils/conversions';
import { calculateEstimate, buildWhatsAppLink, PRICING_UNIT_LABEL, STOCK_BADGE, TILE_TYPE_LABEL } from '../utils/estimate';
import { printCustomerQuote } from '../utils/quotePrint';
import { resolveMediaUrl } from '../utils/media';

import { withStoreQuery } from '../utils/api';

export default function CartCalculation({ 
  selectedProductId, 
  onCalculated 
}: { 
  selectedProductId: string | null;
  onCalculated: () => void;
}) {
  const { products, cart, addToCart, removeFromCart, clearCart, preferredUnit, setPreferredUnit, settings } = useTileContext();

  const activeProduct = useMemo(() => {
    return products.find(p => p.id === selectedProductId) || products[0];
  }, [products, selectedProductId]);

  // Form State
  const [wastage, setWastage] = useState<number>(Number(settings.defaultWastage) || 10);
  useEffect(() => { setWastage(Number(settings.defaultWastage) || 10); }, [settings.defaultWastage]);

  // Quote request state
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [quoteMsg, setQuoteMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isFloorOnly, setIsFloorOnly] = useState(false);
  const [roomWidth, setRoomWidth] = useState<number | ''>('');
  const [roomDepth, setRoomDepth] = useState<number | ''>('');
  const [roomHeight, setRoomHeight] = useState<number | ''>('');
  
  const [deductions, setDeductions] = useState<Deduction[]>([]);

  const addDeduction = (type: 'door' | 'window' | 'exhaust') => {
    setDeductions([
      ...deductions, 
      { id: generateId(), name: `New ${type}`, width: 0, height: 0 }
    ]);
  };

  const updateDeduction = (id: string, field: keyof Deduction, value: string | number) => {
    setDeductions(deductions.map(d => d.id === id ? { ...d, [field]: value } : d));
  };

  const removeDeduction = (id: string) => {
    setDeductions(deductions.filter(d => d.id !== id));
  };

  // Calculations
  const calculated = useMemo(() => {
    if (!activeProduct || roomWidth === '' || roomDepth === '' || (!isFloorOnly && roomHeight === '')) {
      return null;
    }

    // Convert everything from preferredUnit to MM
    const w = convertToMM(Number(roomWidth), preferredUnit);
    const d = convertToMM(Number(roomDepth), preferredUnit);
    const h = isFloorOnly ? 0 : convertToMM(Number(roomHeight), preferredUnit);

    // Gross area in mm^2
    let totalArea = 0;
    if (isFloorOnly) {
      totalArea = w * d;
    } else {
      totalArea = (2 * w + 2 * d) * h;
    }

    // Deductions in mm^2
    const deductionsArea = deductions.reduce((sum, item) => {
      const dw = convertToMM(Number(item.width), preferredUnit);
      const dh = convertToMM(Number(item.height), preferredUnit);
      return sum + (dw * dh);
    }, 0);
    
    const netArea = Math.max(0, totalArea - deductionsArea);

    return calculateEstimate(activeProduct, netArea, wastage);
  }, [activeProduct, roomWidth, roomDepth, roomHeight, isFloorOnly, deductions, preferredUnit, wastage]);

  const handleAddToCart = () => {
    if (!calculated || !activeProduct) return;
    
    addToCart({
      id: generateId(),
      product: activeProduct,
      roomWidth: convertToMM(Number(roomWidth), preferredUnit),
      roomDepth: convertToMM(Number(roomDepth), preferredUnit),
      roomHeight: isFloorOnly ? 0 : convertToMM(Number(roomHeight), preferredUnit),
      isFloorOnly,
      deductions,
      calculated
    });
    
    // Reset form
    setRoomWidth('');
    setRoomDepth('');
    setRoomHeight('');
    setDeductions([]);
    onCalculated(); // switch tab to view cart
  };

  const quoteLines = cart.map(item => ({
    name: item.product.name,
    qty: `${item.calculated.quantity ?? item.calculated.boxesNeeded} ${item.calculated.unitLabel ?? 'boxes'}`,
    price: item.calculated.totalPrice,
  }));
  const cartTotal = Math.round(cart.reduce((sum, item) => sum + item.calculated.totalPrice, 0));
  const whatsappHref = settings.whatsappNumber
    ? buildWhatsAppLink(settings.whatsappNumber, settings.shopName, quoteLines, cartTotal, { name: custName })
    : '';

  const handleSubmitQuote = async () => {
    if (!custName.trim() || !custPhone.trim()) {
      setQuoteMsg({ ok: false, text: 'Please enter your name and phone number.' });
      return;
    }
    try {
      const res = await fetch(withStoreQuery('/quotes'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerName: custName, customerPhone: custPhone, items: quoteLines, total: cartTotal }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setQuoteMsg({ ok: true, text: 'Quote sent! The shop will contact you shortly.' });
      clearCart();
    } catch (e: any) {
      setQuoteMsg({ ok: false, text: e.message || 'Could not send quote. Try WhatsApp instead.' });
    }
  };

  return (
    <div className="space-y-8 pb-10 max-w-6xl mx-auto">
      
      {quoteMsg?.ok && cart.length === 0 && (
        <div className="bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-2xl p-4 text-center font-bold text-sm">{quoteMsg.text}</div>
      )}

      {/* Top Header */}
      <div className="flex justify-between items-center bg-white/40 p-4 rounded-3xl backdrop-blur-md shadow-sm border border-white/50">
        <h1 className="text-2xl font-extrabold bg-gradient-to-br from-pink-600 to-rose-600 bg-clip-text text-transparent">
          Calculator
        </h1>
        {/* Global Unit Selector */}
        <select 
          value={preferredUnit}
          onChange={(e) => setPreferredUnit(e.target.value as MeasurementUnit)}
          className="bg-pink-100 text-pink-700 font-bold border-none outline-none rounded-xl px-3 py-1.5 shadow-sm text-sm"
        >
          <option value="mm">MM</option>
          <option value="cm">CM</option>
          <option value="inches">Inches</option>
          <option value="feet">Feet</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start flex-col-reverse lg:flex-row">
        {/* Calculator Form */}
        <div className="lg:col-span-7">
          {activeProduct ? (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white/60 backdrop-blur-xl rounded-3xl p-6 shadow-xl shadow-pink-100/50 border border-white/60 relative overflow-hidden"
            >
              <div className="absolute -top-10 -left-10 w-40 h-40 bg-pink-200/50 rounded-full blur-3xl" />

              <div className="mb-6 relative z-10 flex gap-4 items-center">
                {activeProduct.imageUrl && (
                  <img src={resolveMediaUrl(activeProduct.imageUrl)} alt={activeProduct.name} className="w-16 h-16 rounded-2xl object-cover shadow-sm border border-white" />
                )}
                <div>
                  <h2 className="text-xl font-bold text-slate-800">{activeProduct.name}</h2>
                  <p className="text-sm font-bold text-pink-500">
                    {formatUnit(activeProduct.tileWidth, preferredUnit)} x {formatUnit(activeProduct.tileHeight, preferredUnit)}
                    <span className="text-slate-500"> · PKR {activeProduct.boxPrice}/{PRICING_UNIT_LABEL[activeProduct.pricingMode || 'PER_BOX'].short}</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 font-bold">
                      {TILE_TYPE_LABEL[activeProduct.tileType || 'BOXED']}{activeProduct.originCountry ? ` · ${activeProduct.originCountry}` : ''}
                    </span>
                    {activeProduct.stockStatus && (
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${STOCK_BADGE[activeProduct.stockStatus].cls}`}>
                        {STOCK_BADGE[activeProduct.stockStatus].label}
                        {activeProduct.stockStatus === 'MADE_TO_ORDER' && activeProduct.leadTimeDays ? ` · ${activeProduct.leadTimeDays} days` : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center p-1 mb-6 bg-white/50 rounded-2xl border border-white/80 shadow-inner relative z-10">
                <button 
                  onClick={() => setIsFloorOnly(false)}
                  className={`flex-1 py-2.5 rounded-xl font-bold transition-all text-sm ${!isFloorOnly ? 'bg-white text-pink-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  Walls
                </button>
                <button 
                  onClick={() => setIsFloorOnly(true)}
                  className={`flex-1 py-2.5 rounded-xl font-bold transition-all text-sm ${isFloorOnly ? 'bg-white text-pink-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  Floor
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-6 relative z-10">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Width ({preferredUnit})</label>
                  <input type="number" step="any" value={roomWidth} onChange={e => setRoomWidth(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/50 focus:bg-white focus:border-pink-400 focus:ring-4 focus:ring-pink-100 outline-none transition-all placeholder:text-slate-400 font-medium text-slate-700" placeholder="0" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Depth ({preferredUnit})</label>
                  <input type="number" step="any" value={roomDepth} onChange={e => setRoomDepth(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/50 focus:bg-white focus:border-pink-400 focus:ring-4 focus:ring-pink-100 outline-none transition-all placeholder:text-slate-400 font-medium text-slate-700" placeholder="0" />
                </div>
                {!isFloorOnly && (
                  <div className="col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-2">Height ({preferredUnit})</label>
                    <input type="number" step="any" value={roomHeight} onChange={e => setRoomHeight(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/50 focus:bg-white focus:border-pink-400 focus:ring-4 focus:ring-pink-100 outline-none transition-all placeholder:text-slate-400 font-medium text-slate-700" placeholder="0" />
                  </div>
                )}
              </div>

              {!isFloorOnly && (
                <div className="mb-6 relative z-10">
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="font-bold text-slate-800">Deductions (Optional)</h3>
                  </div>
                  
                  <div className="flex gap-2 mb-4">
                    <button onClick={() => addDeduction('door')} className="text-xs bg-white text-slate-600 font-bold hover:text-pink-600 px-3 py-2 rounded-xl flex items-center gap-1 shadow-sm border border-white/80 transition-colors"><Plus size={14}/> Door</button>
                    <button onClick={() => addDeduction('window')} className="text-xs bg-white text-slate-600 font-bold hover:text-pink-600 px-3 py-2 rounded-xl flex items-center gap-1 shadow-sm border border-white/80 transition-colors"><Plus size={14}/> Window</button>
                  </div>

                  <div className="space-y-3">
                    {deductions.map(d => (
                      <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} key={d.id} className="flex items-center gap-2 bg-white/50 p-2 rounded-2xl border border-white/80 shadow-sm">
                        <input type="text" value={d.name} onChange={e => updateDeduction(d.id, 'name', e.target.value)} className="w-1/3 px-3 py-2 text-sm font-bold text-slate-600 rounded-xl border border-white/80 bg-white/50 focus:bg-white outline-none" placeholder="Name" />
                        <input type="number" step="any" value={d.width || ''} onChange={e => updateDeduction(d.id, 'width', Number(e.target.value))} className="w-1/3 px-3 py-2 text-sm font-bold text-slate-600 rounded-xl border border-white/80 bg-white/50 focus:bg-white outline-none" placeholder={`W (${preferredUnit})`} />
                        <input type="number" step="any" value={d.height || ''} onChange={e => updateDeduction(d.id, 'height', Number(e.target.value))} className="w-1/3 px-3 py-2 text-sm font-bold text-slate-600 rounded-xl border border-white/80 bg-white/50 focus:bg-white outline-none" placeholder={`H (${preferredUnit})`} />
                        <button onClick={() => removeDeduction(d.id)} className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"><Trash2 size={18}/></button>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mb-6 relative z-10">
                <div className="flex justify-between items-center mb-2">
                  <label className="text-sm font-bold text-slate-700">Wastage / Cutting Allowance</label>
                  <span className="text-sm font-extrabold text-pink-600">{wastage}%</span>
                </div>
                <input type="range" min={0} max={20} step={1} value={wastage} onChange={e => setWastage(Number(e.target.value))} className="w-full accent-pink-600" />
                <p className="text-xs text-slate-500 font-medium mt-1">Extra tiles for cuts &amp; breakage. 5–10% is typical (diagonal layouts need ~15%).</p>
              </div>

              {calculated && (
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-gradient-to-br from-pink-500 to-rose-500 p-5 rounded-2xl shadow-lg text-white mb-6 relative z-10">
                  <h3 className="font-extrabold text-white/90 mb-3 uppercase tracking-wider text-sm">Results</h3>
                  <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-sm">
                    <div>
                      <p className="text-white/70 font-semibold mb-0.5">Net Area</p>
                      <p className="text-xl font-bold">{Math.round(calculated.totalArea / 10000) / 100} m²</p>
                    </div>
                    <div>
                      <p className="text-white/70 font-semibold mb-0.5">Tiles (+{calculated.wastagePercent}%)</p>
                      <p className="text-xl font-bold">{calculated.tilesNeeded} pcs</p>
                    </div>
                    <div>
                      <p className="text-white/70 font-semibold mb-0.5">{(activeProduct.pricingMode || 'PER_BOX') === 'PER_BOX' ? 'Boxes To Buy' : 'Quantity'}</p>
                      <p className="text-xl font-bold bg-white/20 inline-block px-2 py-0.5 rounded-lg">{calculated.quantity} <span className="text-sm">{(activeProduct.pricingMode || 'PER_BOX') === 'PER_BOX' ? '' : calculated.unitLabel}</span></p>
                    </div>
                    <div>
                      <p className="text-white/70 font-semibold mb-0.5">Price</p>
                      <p className="text-2xl font-extrabold text-white">PKR {Math.round(calculated.totalPrice).toLocaleString()}</p>
                    </div>
                  </div>
                  {calculated.belowMinOrder && (
                    <p className="mt-3 text-xs font-bold bg-white/20 rounded-lg px-3 py-2">Minimum order for this tile is {activeProduct.minOrderArea} sq.ft — shop may adjust the price.</p>
                  )}
                  {activeProduct.stockStatus === 'MADE_TO_ORDER' && (
                    <p className="mt-3 text-xs font-bold bg-white/20 rounded-lg px-3 py-2">Made to order — ready in about {activeProduct.leadTimeDays || '—'} days after confirmation.</p>
                  )}
                </motion.div>
              )}

              <button
                disabled={!calculated}
                onClick={handleAddToCart}
                className="w-full py-4 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 disabled:from-slate-300 disabled:to-slate-400 disabled:cursor-not-allowed text-white rounded-2xl font-bold transition-all shadow-[0_8px_20px_rgba(225,29,72,0.3)] hover:shadow-[0_8px_25px_rgba(225,29,72,0.5)] disabled:shadow-none hover:-translate-y-0.5 flex items-center justify-center gap-2 active:scale-95 relative z-10"
              >
                <Save size={20} />
                Save Estimate to Cart
              </button>
            </motion.div>
          ) : (
            <div className="text-center py-20 bg-white/50 backdrop-blur-xl rounded-3xl border border-white/60 shadow-lg">
              <p className="text-slate-600 font-medium text-lg mb-2">No product selected.</p>
              <p className="text-slate-400 text-sm">Please go to the Shop and select a tile first.</p>
            </div>
          )}
        </div>

        {/* Cart Summary */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <AnimatePresence>
            {cart.length > 0 ? (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-white/60 backdrop-blur-xl rounded-3xl p-5 shadow-xl shadow-rose-100/50 border border-white/60 overflow-hidden"
              >
                <h2 className="text-lg font-extrabold text-slate-800 mb-4 flex items-center gap-2">
                  <span className="bg-gradient-to-r from-pink-500 to-rose-500 text-white p-1.5 rounded-lg"><ShoppingCartIcon /></span>
                  Your Cart
                </h2>
                <div className="space-y-3">
                  {cart.map(item => (
                    <div key={item.id} className="flex justify-between items-center p-3 bg-white/80 rounded-2xl border border-white shadow-sm">
                      <div>
                        <p className="font-bold text-slate-700">{item.product.name}</p>
                        <p className="text-sm font-semibold text-pink-600">
                          {item.calculated.quantity ?? item.calculated.boxesNeeded} {item.calculated.unitLabel ?? 'boxes'}
                          {item.calculated.wastagePercent !== undefined ? ` (+${item.calculated.wastagePercent}% wastage)` : ''} = PKR {Math.round(item.calculated.totalPrice).toLocaleString()}
                        </p>
                      </div>
                      <button onClick={() => removeFromCart(item.id)} className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors">
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                  <div className="pt-4 mt-2 border-t border-slate-200">
                    <p className="font-extrabold text-xl text-right text-slate-800">
                      Total: <span className="text-rose-600">PKR {cartTotal.toLocaleString()}</span>
                    </p>
                  </div>

                  {/* Send quote to shop */}
                  <div className="pt-4 mt-2 border-t border-slate-200 space-y-3">
                    <p className="text-sm font-bold text-slate-700">Send this estimate to the shop</p>
                    <input value={custName} onChange={e => setCustName(e.target.value)} placeholder="Your name" className="w-full px-4 py-2.5 rounded-xl border-2 border-white/80 bg-white/60 focus:bg-white focus:border-pink-400 outline-none text-sm font-medium" />
                    <input value={custPhone} onChange={e => setCustPhone(e.target.value)} placeholder="Phone number" inputMode="tel" className="w-full px-4 py-2.5 rounded-xl border-2 border-white/80 bg-white/60 focus:bg-white focus:border-pink-400 outline-none text-sm font-medium" />
                    <div className="flex flex-wrap gap-2">
                      <button onClick={handleSubmitQuote} className="flex-1 py-3 bg-gradient-to-r from-pink-600 to-rose-600 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95">
                        <Send size={16} /> Request Quote
                      </button>
                      {settings.whatsappNumber && (
                        <a href={whatsappHref} target="_blank" rel="noreferrer" className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95">
                          <MessageCircle size={16} /> WhatsApp
                        </a>
                      )}
                      <button type="button" onClick={() => printCustomerQuote(cart, settings, { name: custName, phone: custPhone })} className="w-full py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95">
                        <Printer size={16} /> Print / Save PDF Quote
                      </button>
                    </div>
                    {quoteMsg && (
                      <p className={`text-xs font-bold text-center ${quoteMsg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{quoteMsg.text}</p>
                    )}
                  </div>
                </div>
              </motion.div>
            ) : (
              <div className="bg-white/40 backdrop-blur-xl rounded-3xl p-8 border border-white/50 text-center text-slate-500 hidden lg:block">
                 <ShoppingCart className="mx-auto mb-2 text-slate-400" size={32} />
                 <p className="font-medium">Your cart is empty</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function ShoppingCartIcon() {
  return <ShoppingCart size={16} className="text-white" />;
}
