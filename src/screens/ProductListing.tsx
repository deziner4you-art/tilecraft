import React, { useState } from 'react';
import { useTileContext } from '../context/TileContext';
import { ShoppingCart } from 'lucide-react';
import { motion } from 'motion/react';
import { formatUnit } from '../utils/conversions';
import { MeasurementUnit } from '../tileModuleTypes';
import { PRICING_UNIT_LABEL, STOCK_BADGE, TILE_TYPE_LABEL } from '../utils/estimate';
import { resolveMediaUrl } from '../utils/media';

export default function ProductListing({ onCalculate }: { onCalculate: (productId: string) => void }) {
  const { products, preferredUnit, setPreferredUnit } = useTileContext();
  const [categoryFilter, setCategoryFilter] = useState('All Variety');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const filteredProducts = products.filter(p => {
    if (typeFilter !== 'ALL' && (p.tileType || 'BOXED') !== typeFilter) return false;
    if (categoryFilter === 'All Variety') return true;
    return p.category === categoryFilter;
  });

  return (
    <div className="space-y-8 pb-10">
      <div className="flex justify-between items-center bg-white/40 p-4 rounded-3xl backdrop-blur-md shadow-sm border border-white/50">
        <h1 className="text-2xl font-extrabold bg-gradient-to-br from-indigo-600 to-violet-600 bg-clip-text text-transparent">
          Premium Tiles
        </h1>
        <div className="flex items-center gap-3">
          <select 
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-white text-slate-700 font-bold border border-slate-200 outline-none rounded-xl px-4 py-2 shadow-sm text-sm cursor-pointer hover:bg-slate-50 transition-colors"
          >
            <option value="All Variety">All Variety</option>
            <option value="Bathroom">Bathroom</option>
            <option value="Bedroom">Bedroom</option>
            <option value="Kitchen">Kitchen</option>
            <option value="Floor">Floor</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-white text-slate-700 font-bold border border-slate-200 outline-none rounded-xl px-4 py-2 shadow-sm text-sm cursor-pointer hover:bg-slate-50 transition-colors"
          >
            <option value="ALL">All Types</option>
            <option value="BOXED">Boxed</option>
            <option value="IMPORTED">Imported</option>
            <option value="CUSTOMIZED">Customized</option>
          </select>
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
          <div className="px-4 py-1.5 bg-violet-100 text-violet-700 font-bold rounded-full text-sm shadow-inner hidden sm:block">
            {products.length} {products.length === 1 ? 'item' : 'items'}
          </div>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="text-center py-20 bg-white/50 backdrop-blur-xl rounded-3xl border border-white/60 shadow-lg">
          <div className="w-20 h-20 bg-violet-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <ShoppingCart className="text-violet-400" size={32} />
          </div>
          <p className="text-slate-600 font-medium text-lg">No products available in this category.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredProducts.map((product, index) => (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              key={product.id}
              className="bg-white/60 backdrop-blur-xl rounded-3xl p-5 shadow-xl shadow-indigo-100/50 border border-white/60 hover:shadow-2xl hover:shadow-violet-200/50 transition-all group overflow-hidden relative flex flex-col h-full"
            >
              {/* Card background decoration */}
              <div className="absolute -right-10 -top-10 w-32 h-32 bg-gradient-to-br from-violet-200 to-pink-200 rounded-full blur-2xl opacity-50 group-hover:scale-150 transition-transform duration-700" />
              
              {product.imageUrl ? (
                <div className="mb-5 rounded-2xl overflow-hidden h-48 w-full border-2 border-white/80 shadow-md relative z-10">
                  <img src={resolveMediaUrl(product.imageUrl)} alt={product.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                </div>
              ) : (
                <div className="mb-5 rounded-2xl h-48 w-full bg-gradient-to-tr from-slate-100 to-slate-200 flex items-center justify-center border-2 border-white/80 shadow-inner relative z-10">
                   <span className="text-slate-400 font-medium">No Image</span>
                </div>
              )}
              
              <div className="relative z-10 flex flex-col flex-1">
                <div className="flex justify-between items-start mb-4 gap-2">
                  <h2 className="text-xl font-bold text-slate-800 leading-tight line-clamp-2 min-h-[3.5rem] pr-2 flex-1">{product.name}</h2>
                  <span className="text-slate-500 text-sm font-bold whitespace-nowrap mt-0.5 shrink-0">
                    {formatUnit(product.tileWidth, preferredUnit)} x {formatUnit(product.tileHeight, preferredUnit)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 font-bold">
                    {TILE_TYPE_LABEL[product.tileType || 'BOXED']}{product.originCountry ? ` · ${product.originCountry}` : ''}
                  </span>
                  {product.stockStatus && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${STOCK_BADGE[product.stockStatus].cls}`}>
                      {STOCK_BADGE[product.stockStatus].label}
                      {product.stockStatus === 'MADE_TO_ORDER' && product.leadTimeDays ? ` · ${product.leadTimeDays} days` : ''}
                    </span>
                  )}
                </div>
                <div className="flex w-full gap-2 mb-5">
                  {(product.pricingMode || 'PER_BOX') === 'PER_BOX' && (
                    <span className="flex-1 py-2.5 bg-pink-600 text-white text-xs font-bold rounded-xl shadow-sm text-center">
                      {product.tilesPerBox} tiles/box
                    </span>
                  )}
                  <span className="flex-1 py-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-sm text-center">
                    PKR {product.boxPrice}/{PRICING_UNIT_LABEL[product.pricingMode || 'PER_BOX'].short}
                  </span>
                </div>
                
                <div className="mt-auto pt-2">
                  <button
                    onClick={() => onCalculate(product.id)}
                    className="w-full py-3.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white rounded-2xl font-bold transition-all shadow-[0_8px_20px_rgba(139,92,246,0.3)] hover:shadow-[0_8px_25px_rgba(139,92,246,0.5)] hover:-translate-y-0.5 flex items-center justify-center gap-2 active:scale-95"
                  >
                    <ShoppingCart size={20} />
                    Calculate & Add
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
