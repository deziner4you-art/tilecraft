import React from 'react';
import { ShoppingCart, LayoutGrid, Settings } from 'lucide-react';
import { useTileContext } from '../context/TileContext';
import { motion, AnimatePresence } from 'motion/react';
import DesktopHeroSlider from './DesktopHeroSlider';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: 'shop' | 'cart' | 'admin';
  setActiveTab: (tab: 'shop' | 'cart' | 'admin') => void;
}

export default function TileLayout({ children, activeTab, setActiveTab }: LayoutProps) {
  const { cart, settings } = useTileContext();

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 text-slate-900 font-sans selection:bg-pink-300 relative overflow-hidden">
      
      {/* Decorative Background Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-purple-300/40 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-pink-300/40 rounded-full blur-3xl pointer-events-none"></div>

      {/* Header (Top Navigation) */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-white/60 backdrop-blur-xl border-b border-white/50 z-50 flex items-center justify-between px-4 sm:px-8 shadow-sm">
        <h1 className="text-2xl font-extrabold bg-gradient-to-r from-violet-600 via-fuchsia-600 to-pink-600 bg-clip-text text-transparent drop-shadow-sm">
          {settings.shopName || 'TileCraft Pro'}
        </h1>
        
        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center gap-8">
          <button onClick={() => setActiveTab('shop')} className={`font-bold transition-colors flex items-center gap-2 ${activeTab === 'shop' ? 'text-violet-600' : 'text-slate-500 hover:text-slate-800'}`}>
            <LayoutGrid size={18} /> Shop
          </button>
          <button onClick={() => setActiveTab('cart')} className={`font-bold transition-colors flex items-center gap-2 ${activeTab === 'cart' ? 'text-pink-600' : 'text-slate-500 hover:text-slate-800'}`}>
            <ShoppingCart size={18} /> Calc
            {cart.length > 0 && <span className="bg-gradient-to-r from-pink-500 to-rose-500 text-white text-[10px] px-2 py-0.5 rounded-full shadow-sm">{cart.length}</span>}
          </button>
          <button onClick={() => setActiveTab('admin')} className={`font-bold transition-colors flex items-center gap-2 ${activeTab === 'admin' ? 'text-fuchsia-600' : 'text-slate-500 hover:text-slate-800'}`}>
            <Settings size={18} /> Admin
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="pb-32 min-h-screen relative z-10 w-full flex flex-col pt-16">
        {activeTab === 'shop' && <DesktopHeroSlider />}
        
        <div className="px-4 sm:px-6 max-w-7xl mx-auto w-full pt-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Bottom Navigation Bar (Mobile Only) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/60 backdrop-blur-xl border-t border-white/50 pb-safe z-50 shadow-[0_-4px_30px_rgba(0,0,0,0.05)] rounded-t-3xl">
        <div className="flex justify-around items-center h-20 max-w-lg mx-auto px-2">
          
          <button
            onClick={() => setActiveTab('shop')}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1.5 transition-all duration-300 relative ${
              activeTab === 'shop' ? 'text-violet-600 scale-110' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            {activeTab === 'shop' && <div className="absolute -top-3 w-1.5 h-1.5 bg-violet-600 rounded-full" />}
            <LayoutGrid size={26} strokeWidth={activeTab === 'shop' ? 2.5 : 2} />
            <span className="text-[11px] font-bold uppercase tracking-wider">Shop</span>
          </button>

          <button
            onClick={() => setActiveTab('cart')}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1.5 transition-all duration-300 relative ${
              activeTab === 'cart' ? 'text-pink-600 scale-110' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            {activeTab === 'cart' && <div className="absolute -top-3 w-1.5 h-1.5 bg-pink-600 rounded-full" />}
            <div className="relative">
              <ShoppingCart size={26} strokeWidth={activeTab === 'cart' ? 2.5 : 2} />
              {cart.length > 0 && (
                <span className="absolute -top-2 -right-3 bg-gradient-to-r from-pink-500 to-rose-500 text-white text-[11px] font-bold h-5 w-5 rounded-full flex items-center justify-center shadow-lg border-2 border-white">
                  {cart.length}
                </span>
              )}
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider">Calc</span>
          </button>

          <button
            onClick={() => setActiveTab('admin')}
            className={`flex flex-col items-center justify-center w-full h-full space-y-1.5 transition-all duration-300 relative ${
              activeTab === 'admin' ? 'text-fuchsia-600 scale-110' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            {activeTab === 'admin' && <div className="absolute -top-3 w-1.5 h-1.5 bg-fuchsia-600 rounded-full" />}
            <Settings size={26} strokeWidth={activeTab === 'admin' ? 2.5 : 2} />
            <span className="text-[11px] font-bold uppercase tracking-wider">Admin</span>
          </button>

        </div>
      </nav>
    </div>
  );
}
