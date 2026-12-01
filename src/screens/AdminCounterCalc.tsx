import React, { useState, useMemo } from 'react';
import { useTileContext } from '../context/TileContext';
import { Deduction, MeasurementUnit } from '../tileModuleTypes';
import { Plus, Trash2, Calculator, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { convertToMM, formatUnit, generateId } from '../utils/conversions';
import { calculateEstimate, PRICING_UNIT_LABEL } from '../utils/estimate';
import { resolveMediaUrl } from '../utils/media';

export default function AdminCounterCalc() {
  const { products, preferredUnit, setPreferredUnit, settings } = useTileContext();
  const [wastage, setWastage] = useState<number>(Number(settings.defaultWastage) || 10);
  
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const activeProduct = useMemo(() => {
    return products.find(p => p.id === selectedProductId) || products[0];
  }, [products, selectedProductId]);

  // Form State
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

    const w = convertToMM(Number(roomWidth), preferredUnit);
    const d = convertToMM(Number(roomDepth), preferredUnit);
    const h = isFloorOnly ? 0 : convertToMM(Number(roomHeight), preferredUnit);

    let totalArea = 0;
    if (isFloorOnly) {
      totalArea = w * d;
    } else {
      totalArea = (2 * w + 2 * d) * h;
    }

    const deductionsArea = deductions.reduce((sum, item) => {
      const dw = convertToMM(Number(item.width), preferredUnit);
      const dh = convertToMM(Number(item.height), preferredUnit);
      return sum + (dw * dh);
    }, 0);
    
    const netArea = Math.max(0, totalArea - deductionsArea);

    return calculateEstimate(activeProduct, netArea, wastage);
  }, [activeProduct, roomWidth, roomDepth, roomHeight, isFloorOnly, deductions, preferredUnit, wastage]);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 max-w-6xl mx-auto"
    >
      <div className="flex justify-between items-center bg-white/40 p-4 rounded-3xl backdrop-blur-md shadow-sm border border-white/50">
        <h2 className="text-xl font-extrabold bg-gradient-to-br from-indigo-600 to-violet-600 bg-clip-text text-transparent flex items-center gap-2">
          <Calculator size={24} className="text-indigo-600" /> Counter Calculator
        </h2>
        <select 
          value={preferredUnit}
          onChange={(e) => setPreferredUnit(e.target.value as MeasurementUnit)}
          className="bg-indigo-100 text-indigo-700 font-bold border-none outline-none rounded-xl px-3 py-1.5 shadow-sm text-sm"
        >
          <option value="mm">MM</option>
          <option value="cm">CM</option>
          <option value="inches">Inches</option>
          <option value="feet">Feet</option>
        </select>
      </div>

      <div className="bg-white/60 backdrop-blur-xl rounded-3xl p-6 shadow-xl shadow-indigo-100/50 border border-white/60 relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          <div className="lg:col-span-7 space-y-6">
            {/* Input Type */}
            <div className="flex items-center p-1 bg-white/50 rounded-2xl border border-white/80 shadow-inner relative z-10">
              <button 
                onClick={() => setIsFloorOnly(false)}
                className={`flex-1 py-2.5 rounded-xl font-bold transition-all text-sm ${!isFloorOnly ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Walls
              </button>
              <button 
                onClick={() => setIsFloorOnly(true)}
                className={`flex-1 py-2.5 rounded-xl font-bold transition-all text-sm ${isFloorOnly ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Floor
              </button>
            </div>

            {/* Dimensions */}
            <div className="grid grid-cols-2 gap-4 relative z-10">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Width ({preferredUnit})</label>
                <input type="number" step="any" value={roomWidth} onChange={e => setRoomWidth(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/50 focus:bg-white focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none transition-all font-medium text-slate-700" placeholder="0" />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">Depth ({preferredUnit})</label>
                <input type="number" step="any" value={roomDepth} onChange={e => setRoomDepth(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/50 focus:bg-white focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none transition-all font-medium text-slate-700" placeholder="0" />
              </div>
              {!isFloorOnly && (
                <div className="col-span-2">
                  <label className="block text-sm font-bold text-slate-700 mb-2">Height ({preferredUnit})</label>
                  <input type="number" step="any" value={roomHeight} onChange={e => setRoomHeight(Number(e.target.value) || '')} className="w-full px-4 py-3 rounded-2xl border-2 border-white/80 bg-white/50 focus:bg-white focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none transition-all font-medium text-slate-700" placeholder="0" />
                </div>
              )}
            </div>

            {/* Wastage */}
            <div className="relative z-10">
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-bold text-slate-700">Wastage / Cutting Allowance</label>
                <span className="text-sm font-extrabold text-indigo-600">{wastage}%</span>
              </div>
              <input type="range" min={0} max={20} step={1} value={wastage} onChange={e => setWastage(Number(e.target.value))} className="w-full accent-indigo-600" />
            </div>

            {/* Deductions */}
            {!isFloorOnly && (
              <div className="relative z-10">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold text-slate-800">Deductions</h3>
                </div>
                
                <div className="flex gap-2 mb-4">
                  <button onClick={() => addDeduction('door')} className="text-xs bg-white text-slate-600 font-bold hover:text-indigo-600 px-3 py-2 rounded-xl flex items-center gap-1 shadow-sm border border-white/80 transition-colors"><Plus size={14}/> Door</button>
                  <button onClick={() => addDeduction('window')} className="text-xs bg-white text-slate-600 font-bold hover:text-indigo-600 px-3 py-2 rounded-xl flex items-center gap-1 shadow-sm border border-white/80 transition-colors"><Plus size={14}/> Window</button>
                </div>

                <div className="space-y-3">
                  {deductions.map(d => (
                    <div key={d.id} className="flex items-center gap-2 bg-white/50 p-2 rounded-2xl border border-white/80 shadow-sm">
                      <input type="text" value={d.name} onChange={e => updateDeduction(d.id, 'name', e.target.value)} className="w-1/3 px-3 py-2 text-sm font-bold text-slate-600 rounded-xl border border-white/80 bg-white/50 focus:bg-white outline-none" placeholder="Name" />
                      <input type="number" step="any" value={d.width || ''} onChange={e => updateDeduction(d.id, 'width', Number(e.target.value))} className="w-1/3 px-3 py-2 text-sm font-bold text-slate-600 rounded-xl border border-white/80 bg-white/50 focus:bg-white outline-none" placeholder={`W (${preferredUnit})`} />
                      <input type="number" step="any" value={d.height || ''} onChange={e => updateDeduction(d.id, 'height', Number(e.target.value))} className="w-1/3 px-3 py-2 text-sm font-bold text-slate-600 rounded-xl border border-white/80 bg-white/50 focus:bg-white outline-none" placeholder={`H (${preferredUnit})`} />
                      <button onClick={() => removeDeduction(d.id)} className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"><Trash2 size={18}/></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Results Sidebar */}
          <div className="lg:col-span-5 flex flex-col gap-6 lg:sticky lg:top-24">
            
            {/* Big Product Image & Selection */}
            <div className="bg-white/80 p-5 rounded-3xl border border-white/60 shadow-lg relative z-20">
              {activeProduct?.imageUrl ? (
                  <img src={resolveMediaUrl(activeProduct.imageUrl)} alt="" className="w-full h-56 object-cover rounded-2xl mb-5 shadow-sm border border-white" />
              ) : (
                  <div className="w-full h-56 rounded-2xl bg-slate-200 border border-white shadow-sm mb-5 flex flex-col items-center justify-center">
                    <span className="text-slate-400 font-bold">No Image Available</span>
                  </div>
              )}
              
              <div className="relative">
                <button
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="w-full text-left px-5 py-4 rounded-2xl border-2 border-white/80 bg-white hover:bg-slate-50 focus:bg-white focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none transition-all flex items-center justify-between shadow-sm"
                >
                    <span className="font-extrabold text-slate-800 text-lg truncate">
                      {activeProduct ? activeProduct.name : 'Select a product...'}
                    </span>
                    <ChevronDown size={24} className={`text-slate-400 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                </button>

                {/* Dropdown Menu */}
                <AnimatePresence>
                  {isDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="absolute top-full left-0 right-0 mt-2 bg-white/95 backdrop-blur-xl border-2 border-white/80 rounded-2xl shadow-xl z-50 max-h-[300px] overflow-y-auto"
                    >
                      {products.map(p => (
                        <button
                          key={p.id}
                          onClick={() => {
                            setSelectedProductId(p.id);
                            setIsDropdownOpen(false);
                          }}
                          className={`w-full text-left p-3 flex items-center gap-4 hover:bg-indigo-50 transition-colors border-b border-slate-100 last:border-0 ${p.id === selectedProductId ? 'bg-indigo-50/50' : ''}`}
                        >
                          {p.imageUrl ? (
                              <img src={resolveMediaUrl(p.imageUrl)} alt="" className="w-10 h-10 rounded-xl object-cover shadow-sm border border-white shrink-0" />
                          ) : (
                              <div className="w-10 h-10 rounded-xl bg-slate-200 border border-white shadow-sm shrink-0 flex items-center justify-center">
                                <span className="text-slate-400 text-[8px] font-bold">NO IMG</span>
                              </div>
                          )}
                          <div>
                              <p className="font-bold text-slate-800 leading-tight">{p.name}</p>
                              <p className="text-xs font-semibold text-slate-500 mt-0.5">{formatUnit(p.tileWidth, preferredUnit)} x {formatUnit(p.tileHeight, preferredUnit)}</p>
                          </div>
                        </button>
                      ))}
                      {products.length === 0 && <div className="p-4 text-slate-400 text-sm">No products available</div>}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {activeProduct && (
                <div className="mt-5 px-3 flex justify-between items-center bg-slate-50/50 p-3 rounded-2xl border border-slate-100">
                  <div>
                    <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-0.5">Dimensions</p>
                    <p className="text-slate-700 font-bold">{formatUnit(activeProduct.tileWidth, preferredUnit)} x {formatUnit(activeProduct.tileHeight, preferredUnit)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-0.5">Price</p>
                    <p className="text-indigo-600 font-bold">PKR {activeProduct.boxPrice} <span className="text-xs text-slate-500">/ {PRICING_UNIT_LABEL[activeProduct.pricingMode || 'PER_BOX'].short}</span></p>
                  </div>
                </div>
              )}
            </div>

            <AnimatePresence>
              {calculated ? (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden relative z-10">
                  <div className="bg-gradient-to-br from-indigo-500 to-violet-600 p-6 rounded-3xl shadow-xl text-white">
                    <h3 className="font-extrabold text-white/90 mb-5 uppercase tracking-widest text-xs flex items-center gap-2"><Calculator size={16}/> Quote Ready</h3>
                    <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                      <div>
                        <p className="text-white/70 font-semibold mb-1 text-xs tracking-wider">NET AREA</p>
                        <p className="text-2xl font-bold">{Math.round(calculated.totalArea / 10000) / 100} <span className="text-base text-white/80">m²</span></p>
                      </div>
                      <div>
                        <p className="text-white/70 font-semibold mb-1 text-xs tracking-wider">TILES NEEDED (+{calculated.wastagePercent}%)</p>
                        <p className="text-2xl font-bold">{calculated.tilesNeeded} <span className="text-base text-white/80">pcs</span></p>
                      </div>
                      <div className="col-span-2 pt-5 border-t border-white/20 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-end bg-white/5 rounded-2xl p-4">
                        <div>
                          <p className="text-white/70 font-semibold mb-1 text-xs tracking-wider">{(activeProduct?.pricingMode || 'PER_BOX') === 'PER_BOX' ? 'BOXES TO SUPPLY' : `QUANTITY (${calculated.unitLabel.toUpperCase()})`}</p>
                          <p className="text-3xl font-black bg-white/20 inline-block px-3 py-1 rounded-xl shadow-inner text-white">{calculated.quantity}</p>
                          {(activeProduct?.pricingMode || 'PER_BOX') !== 'PER_BOX' && <p className="text-xs text-white/70 font-semibold mt-1">≈ {calculated.boxesNeeded} boxes</p>}
                        </div>
                        <div className="sm:text-right w-full sm:w-auto mt-2 sm:mt-0">
                          <p className="text-white/70 font-semibold mb-1 text-xs tracking-wider">TOTAL ESTIMATE</p>
                          <p className="text-3xl font-black text-white drop-shadow-md">PKR {calculated.totalPrice.toFixed(0)}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <div className="bg-white/40 backdrop-blur-xl rounded-3xl p-8 border border-white/50 text-center text-slate-500 hidden lg:flex flex-col items-center justify-center min-h-[150px]">
                  <Calculator className="mx-auto mb-3 text-slate-400" size={36} />
                  <p className="font-bold text-slate-500">Enter room dimensions<br/>to generate quote</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
