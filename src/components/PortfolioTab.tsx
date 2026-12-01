/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Trash2, ExternalLink, Calendar, MapPin, Grid, Layers, Sparkles, Send, Check } from 'lucide-react';
import { RoomEstimate, PortfolioItem, Unit } from '../types';
import { PORTFOLIO_PROJECTS, TILE_SIZES, GROUT_GAPS } from '../data';
import { calculateEstimate, formatCurrency, formatNumber } from '../utils';

interface PortfolioTabProps {
  savedRooms: RoomEstimate[];
  onDeleteRoom: (id: string) => void;
  onClearRooms: () => void;
  onApplySpecs: (specs: { tileSizeId: string; groutGapId: string; surfaceType: any }) => void;
  onNavigateToTab: (tab: string) => void;
}

export default function PortfolioTab({
  savedRooms,
  onDeleteRoom,
  onClearRooms,
  onApplySpecs,
  onNavigateToTab,
}: PortfolioTabProps) {
  const [activeSection, setActiveSection] = useState<'estimates' | 'gallery'>('estimates');

  // Calculate cumulative summary of all saved estimates
  const totalCost = savedRooms.reduce((sum, r) => {
    const tile = TILE_SIZES.find(t => t.id === r.tileSizeId) || TILE_SIZES[0];
    const grout = GROUT_GAPS.find(g => g.id === r.groutGapId) || GROUT_GAPS[0];
    const res = calculateEstimate({
      unit: r.unit,
      length: r.length,
      width: r.width,
      tileSize: tile,
      groutGap: grout,
      wastagePercent: r.wastagePercent,
      pricePerSqFt: r.pricePerSqFt,
    });
    return sum + res.totalCost;
  }, 0);

  const totalAreaSqFt = savedRooms.reduce((sum, r) => {
    const tile = TILE_SIZES.find(t => t.id === r.tileSizeId) || TILE_SIZES[0];
    const grout = GROUT_GAPS.find(g => g.id === r.groutGapId) || GROUT_GAPS[0];
    const res = calculateEstimate({
      unit: r.unit,
      length: r.length,
      width: r.width,
      tileSize: tile,
      groutGap: grout,
      wastagePercent: r.wastagePercent,
      pricePerSqFt: r.pricePerSqFt,
    });
    return sum + res.roomAreaSqFt;
  }, 0);

  const totalBoxes = savedRooms.reduce((sum, r) => {
    const tile = TILE_SIZES.find(t => t.id === r.tileSizeId) || TILE_SIZES[0];
    const grout = GROUT_GAPS.find(g => g.id === r.groutGapId) || GROUT_GAPS[0];
    const res = calculateEstimate({
      unit: r.unit,
      length: r.length,
      width: r.width,
      tileSize: tile,
      groutGap: grout,
      wastagePercent: r.wastagePercent,
      pricePerSqFt: r.pricePerSqFt,
    });
    return sum + res.boxesNeeded;
  }, 0);

  return (
    <div className="space-y-6">
      
      {/* Tab Menu Header */}
      <section className="flex flex-col gap-3 animate-fade-in">
        <h2 className="font-display text-2xl font-black text-primary-container tracking-tight sm:text-3xl">
          Project Portfolio
        </h2>
        <div className="flex bg-surface-container rounded-xl p-1 border border-white/5">
          <button
            onClick={() => setActiveSection('estimates')}
            className={`flex-1 py-2.5 text-center rounded-lg font-sans text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeSection === 'estimates'
                ? 'bg-primary-container text-on-primary-container shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Active Estimate ({savedRooms.length})
          </button>
          <button
            onClick={() => setActiveSection('gallery')}
            className={`flex-1 py-2.5 text-center rounded-lg font-sans text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeSection === 'gallery'
                ? 'bg-primary-container text-on-primary-container shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Inspiration Gallery
          </button>
        </div>
      </section>

      {/* Estimates Section */}
      {activeSection === 'estimates' && (
        <div className="space-y-5">
          {savedRooms.length === 0 ? (
            /* Empty State */
            <div className="glass-card rounded-2xl p-8 text-center space-y-4 shadow-sm border border-dashed border-white/10">
              <div className="mx-auto w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center border border-white/5 text-on-surface-variant/40">
                <Grid className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-sans font-bold text-sm text-on-surface">
                  No Saved Estimates Yet
                </h3>
                <p className="font-sans text-xs text-on-surface-variant/60 max-w-xs mx-auto leading-relaxed">
                  Design your first room and click "Save to Project" to see your complete breakdown list here.
                </p>
              </div>
              <button
                onClick={() => onNavigateToTab('calculator')}
                className="inline-flex items-center gap-1.5 bg-primary-container text-on-primary-container px-5 py-2.5 rounded-full text-xs font-bold tracking-wider uppercase cursor-pointer hover:bg-primary-container/90 transition-all duration-150 active:scale-95 shadow-sm"
              >
                Go to Calculator
              </button>
            </div>
          ) : (
            /* Saved Rooms List */
            <div className="space-y-4">
              <div className="flex justify-between items-center px-1">
                <span className="text-[11px] font-bold text-on-surface-variant/60 uppercase tracking-widest">
                  Estimate Room Breakdown
                </span>
                <button
                  onClick={onClearRooms}
                  className="text-[10px] font-bold text-rose-400 hover:text-rose-300 uppercase tracking-wider bg-rose-500/10 px-2.5 py-1 rounded-lg border border-rose-500/10 cursor-pointer"
                >
                  Clear All
                </button>
              </div>

              <div className="space-y-3.5">
                {savedRooms.map((room) => {
                  const tile = TILE_SIZES.find(t => t.id === room.tileSizeId) || TILE_SIZES[0];
                  const grout = GROUT_GAPS.find(g => g.id === room.groutGapId) || GROUT_GAPS[0];
                  const roomRes = calculateEstimate({
                    unit: room.unit,
                    length: room.length,
                    width: room.width,
                    tileSize: tile,
                    groutGap: grout,
                    wastagePercent: room.wastagePercent,
                    pricePerSqFt: room.pricePerSqFt,
                  });

                  return (
                    <div 
                      key={room.id}
                      className="glass-card rounded-xl p-5 border border-white/5 relative group hover:border-primary-container/20 transition-all duration-200"
                    >
                      {/* Delete button */}
                      <button
                        onClick={() => onDeleteRoom(room.id)}
                        className="absolute top-4 right-4 text-on-surface-variant/40 hover:text-rose-400 transition-colors p-1 rounded-lg hover:bg-white/5 cursor-pointer"
                        title="Delete Room"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>

                      {/* Room Header */}
                      <div className="space-y-0.5">
                        <span className="inline-block text-[9px] font-extrabold px-2 py-0.5 rounded bg-surface-container-highest text-primary-container border border-white/5 uppercase tracking-wide">
                          {room.surfaceType} • {room.unit}
                        </span>
                        <h4 className="font-sans font-bold text-base text-on-surface">
                          {room.roomName}
                        </h4>
                      </div>

                      {/* Specs List Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3.5 mt-3.5 border-t border-white/5 text-xs">
                        <div>
                          <p className="text-[10px] text-on-surface-variant/60 uppercase font-bold">Dimensions</p>
                          <p className="font-display font-bold text-on-surface mt-0.5">
                            {room.length} x {room.width} <span className="text-[10px] lowercase text-on-surface-variant">{room.unit.toLowerCase()}</span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-on-surface-variant/60 uppercase font-bold">Tile Selected</p>
                          <p className="font-semibold text-on-surface mt-0.5 truncate">{tile.name}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-on-surface-variant/60 uppercase font-bold">Total Area</p>
                          <p className="font-display font-semibold text-on-surface mt-0.5">
                            {room.unit === Unit.Feet 
                              ? `${formatNumber(roomRes.roomAreaSqFt)} sq ft` 
                              : `${formatNumber(roomRes.roomAreaSqM)} sq m`
                            }
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-on-surface-variant/60 uppercase font-bold">Materials Needed</p>
                          <p className="font-display font-bold text-primary-container mt-0.5">
                            {roomRes.boxesNeeded} Boxes
                          </p>
                        </div>
                      </div>

                      {/* Cost and parameters row */}
                      <div className="flex justify-between items-center pt-3.5 mt-3.5 border-t border-white/5 text-xs text-on-surface-variant/70 font-semibold">
                        <span>
                          Grout: {grout.name} joint | Wastage: {room.wastagePercent}%
                        </span>
                        <span className="font-display font-bold text-sm text-primary-container">
                          {formatCurrency(roomRes.totalCost)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Cumulative Project Summary Card */}
              <div className="bg-primary-container/10 border border-primary-container/20 rounded-2xl p-6 space-y-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <Grid className="text-primary-container h-4 w-4" />
                  <h3 className="font-sans text-xs font-black uppercase tracking-wider text-primary-container">
                    Project Cumulative Summary
                  </h3>
                </div>

                <div className="grid grid-cols-3 gap-2 py-1">
                  <div className="text-center p-2 rounded-xl bg-background/40">
                    <p className="text-[9px] text-on-surface-variant/60 uppercase font-bold">Total Areas</p>
                    <p className="font-display font-black text-sm text-on-surface mt-0.5">
                      {formatNumber(totalAreaSqFt)} <span className="text-[10px] lowercase font-normal">sq ft</span>
                    </p>
                  </div>
                  <div className="text-center p-2 rounded-xl bg-background/40">
                    <p className="text-[9px] text-on-surface-variant/60 uppercase font-bold">Total Boxes</p>
                    <p className="font-display font-black text-sm text-on-surface mt-0.5">
                      {totalBoxes}
                    </p>
                  </div>
                  <div className="text-center p-2 rounded-xl bg-background/40">
                    <p className="text-[9px] text-on-surface-variant/60 uppercase font-bold">Total Estimate</p>
                    <p className="font-display font-black text-sm text-primary-container mt-0.5">
                      {formatCurrency(totalCost)}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => onNavigateToTab('contact')}
                  className="w-full bg-primary-container text-on-primary-container py-3.5 px-6 rounded-full font-display text-xs font-extrabold uppercase tracking-widest flex items-center justify-center gap-2 shadow-md hover:bg-primary-container/90 transition-all cursor-pointer active:scale-95"
                >
                  <Send className="h-4 w-4" />
                  Send Quote Request for project ({savedRooms.length} rooms)
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Gallery Section */}
      {activeSection === 'gallery' && (
        <div className="space-y-6">
          <div className="px-1 text-center max-w-xs mx-auto">
            <h3 className="font-sans text-xs font-bold uppercase tracking-widest text-on-surface-variant">
              Curated Style Presets
            </h3>
            <p className="text-xs text-on-surface-variant/60 mt-1 leading-relaxed">
              Explore exquisite layout projects from our tile artisans. Tap any to apply pre-selected specs immediately to your active calculator.
            </p>
          </div>

          <div className="space-y-6">
            {PORTFOLIO_PROJECTS.map((proj) => (
              <div 
                key={proj.id}
                className="glass-card rounded-2xl overflow-hidden shadow-md border border-white/5 flex flex-col hover:border-primary-container/20 transition-all duration-300 group"
              >
                {/* Visual Image container with spotlight gradient */}
                <div className="relative h-48 sm:h-56 w-full overflow-hidden bg-surface-container-low">
                  <img
                    src={proj.imageUrl}
                    alt={proj.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-transparent to-transparent" />
                  
                  {/* Category Chip */}
                  <span className="absolute top-4 left-4 text-[9px] font-extrabold px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container tracking-wider uppercase shadow">
                    {proj.category}
                  </span>
                </div>

                {/* Info and Content details */}
                <div className="p-5 space-y-3.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1 text-[10px] text-on-surface-variant/70 font-semibold uppercase">
                      <MapPin className="h-3 w-3 text-primary-container" />
                      {proj.location}
                    </div>
                    <h4 className="font-display font-extrabold text-base text-on-surface tracking-tight">
                      {proj.title}
                    </h4>
                  </div>

                  <p className="font-sans text-xs text-on-surface-variant/80 leading-relaxed">
                    {proj.description}
                  </p>

                  {/* Physical Specs Container */}
                  <div className="bg-surface-container-high/60 p-3 rounded-xl border border-white/5 space-y-1">
                    <p className="text-[9px] text-on-surface-variant/50 uppercase font-black tracking-wide">
                      Installation Specs
                    </p>
                    <p className="font-semibold text-xs text-primary-container">
                      {proj.specs}
                    </p>
                  </div>

                  {/* Action to Apply Specs */}
                  <button
                    onClick={() => {
                      let mappedSize = '24x48';
                      if (proj.specs.includes('12" x 12"')) mappedSize = '12x12';
                      else if (proj.specs.includes('24" x 24"')) mappedSize = '24x24';
                      else if (proj.specs.includes('6" x 24"')) mappedSize = '6x24';
                      else if (proj.specs.includes('3" x 6"')) mappedSize = '3x6';
                      else if (proj.specs.includes('12" x 24"')) mappedSize = '12x24';
                      else if (proj.specs.includes('24" x 48"')) mappedSize = '24x48';

                      let mappedGrout = '1/8';
                      if (proj.specs.includes('1/16"')) mappedGrout = '1/16';
                      else if (proj.specs.includes('1/8"')) mappedGrout = '1/8';
                      else if (proj.specs.includes('3/16"')) mappedGrout = '3/16';
                      else if (proj.specs.includes('1/4"')) mappedGrout = '1/4';

                      const surfaceType = proj.category.toLowerCase().includes('bathroom') || proj.category.toLowerCase().includes('wall')
                        ? 'Wall'
                        : 'Floor';

                      onApplySpecs({
                        tileSizeId: mappedSize,
                        groutGapId: mappedGrout,
                        surfaceType,
                      });
                    }}
                    className="w-full border border-primary-container/20 hover:border-primary-container text-primary-container/90 hover:text-primary-container font-sans text-xs font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer bg-primary-container/5 hover:bg-primary-container/10 active:scale-95"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Apply Specs to Calculator
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
