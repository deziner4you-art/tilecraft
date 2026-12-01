/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Calculator, Layers, Mail } from 'lucide-react';

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  savedRoomsCount: number;
}

export default function BottomNav({ activeTab, setActiveTab, savedRoomsCount }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 left-0 w-full flex justify-around items-center h-20 pb-safe px-4 bg-surface-container-highest/95 backdrop-blur-lg border-t border-white/5 shadow-[0_-4px_12px_rgba(0,0,0,0.5)] z-50 rounded-t-xl md:hidden">
      
      {/* Calculator Tab */}
      <button 
        onClick={() => setActiveTab('calculator')}
        className={`flex flex-col items-center justify-center transition-all duration-300 ease-out cursor-pointer py-1.5 px-5 rounded-full ${
          activeTab === 'calculator'
            ? 'bg-primary-container text-on-primary-container font-extrabold scale-105 shadow-md'
            : 'text-on-surface-variant hover:text-primary-container'
        }`}
      >
        <Calculator className="h-5 w-5" />
        <span className="font-sans text-[10px] mt-1 font-bold tracking-wider">
          Calculator
        </span>
      </button>

      {/* Portfolio Tab */}
      <button 
        onClick={() => setActiveTab('portfolio')}
        className={`flex flex-col items-center justify-center transition-all duration-300 ease-out cursor-pointer py-1.5 px-5 rounded-full relative ${
          activeTab === 'portfolio'
            ? 'bg-primary-container text-on-primary-container font-extrabold scale-105 shadow-md'
            : 'text-on-surface-variant hover:text-primary-container'
        }`}
      >
        <Layers className="h-5 w-5" />
        {savedRoomsCount > 0 && (
          <span className="absolute top-1 right-4 flex h-4 w-4 items-center justify-center rounded-full bg-secondary-container text-[9px] font-bold text-on-secondary-container animate-pulse border border-background">
            {savedRoomsCount}
          </span>
        )}
        <span className="font-sans text-[10px] mt-1 font-bold tracking-wider">
          Portfolio
        </span>
      </button>

      {/* Contact Tab */}
      <button 
        onClick={() => setActiveTab('contact')}
        className={`flex flex-col items-center justify-center transition-all duration-300 ease-out cursor-pointer py-1.5 px-5 rounded-full ${
          activeTab === 'contact'
            ? 'bg-primary-container text-on-primary-container font-extrabold scale-105 shadow-md'
            : 'text-on-surface-variant hover:text-primary-container'
        }`}
      >
        <Mail className="h-5 w-5" />
        <span className="font-sans text-[10px] mt-1 font-bold tracking-wider">
          Contact
        </span>
      </button>

    </nav>
  );
}
