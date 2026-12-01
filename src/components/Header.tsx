/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { LayoutGrid, Menu, Calculator, Layers, Mail } from 'lucide-react';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export default function Header({ activeTab, setActiveTab }: HeaderProps) {
  return (
    <header className="fixed top-0 w-full z-50 bg-background/85 backdrop-blur-md border-b border-white/10 shadow-sm">
      <div className="flex items-center justify-between px-6 h-16 w-full max-w-7xl mx-auto">
        
        {/* Brand Logo */}
        <div 
          className="flex items-center gap-2 cursor-pointer select-none"
          onClick={() => setActiveTab('calculator')}
        >
          <div className="p-1.5 rounded-lg bg-primary-container/10 border border-primary-container/25">
            <LayoutGrid className="text-primary-container h-6 w-6" />
          </div>
          <h1 className="font-display text-lg font-black tracking-widest text-primary-container">
            TILE ALLIANCE
          </h1>
        </div>

        {/* Desktop Navigation Links */}
        <div className="hidden md:flex gap-8 items-center">
          <button
            onClick={() => setActiveTab('calculator')}
            className={`font-sans text-sm font-bold uppercase tracking-wider transition-colors duration-200 cursor-pointer flex items-center gap-1.5 py-1 ${
              activeTab === 'calculator'
                ? 'text-primary-container border-b-2 border-primary-container'
                : 'text-on-surface-variant hover:text-primary-container'
            }`}
          >
            <Calculator className="h-4 w-4" />
            Calculator
          </button>
          
          <button
            onClick={() => setActiveTab('portfolio')}
            className={`font-sans text-sm font-bold uppercase tracking-wider transition-colors duration-200 cursor-pointer flex items-center gap-1.5 py-1 ${
              activeTab === 'portfolio'
                ? 'text-primary-container border-b-2 border-primary-container'
                : 'text-on-surface-variant hover:text-primary-container'
            }`}
          >
            <Layers className="h-4 w-4" />
            Portfolio
          </button>
          
          <button
            onClick={() => setActiveTab('contact')}
            className={`font-sans text-sm font-bold uppercase tracking-wider transition-colors duration-200 cursor-pointer flex items-center gap-1.5 py-1 ${
              activeTab === 'contact'
                ? 'text-primary-container border-b-2 border-primary-container'
                : 'text-on-surface-variant hover:text-primary-container'
            }`}
          >
            <Mail className="h-4 w-4" />
            Contact
          </button>
        </div>

        {/* Mobile menu hint (actual navigation is handled elegantly by BottomNav on mobile) */}
        <div className="md:hidden flex items-center">
          <span className="text-[11px] font-bold text-on-surface-variant/60 uppercase tracking-widest">
            {activeTab}
          </span>
        </div>

      </div>
    </header>
  );
}
