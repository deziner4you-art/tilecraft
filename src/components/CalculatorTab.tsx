/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Sliders, Ruler, Grid, ArrowRight, Save, Info, Sparkles, Check, RefreshCw } from 'lucide-react';
import { SurfaceType, Unit, RoomEstimate, TileSizeOption, GroutGapOption } from '../types';
import { TILE_SIZES, GROUT_GAPS } from '../data';
import { calculateEstimate, formatCurrency, formatNumber } from '../utils';

interface CalculatorTabProps {
  onSaveRoom: (room: RoomEstimate) => void;
  onNavigateToTab: (tab: string) => void;
}

export default function CalculatorTab({ onSaveRoom, onNavigateToTab }: CalculatorTabProps) {
  // --- Form States ---
  const [roomName, setRoomName] = useState('');
  const [surfaceType, setSurfaceType] = useState<SurfaceType>(SurfaceType.Floor);
  const [unit, setUnit] = useState<Unit>(Unit.Feet);
  
  // Slider values
  const [length, setLength] = useState<number>(12);
  const [width, setWidth] = useState<number>(10);

  // Specifications
  const [tileSizeId, setTileSizeId] = useState<string>('24x48');
  const [groutGapId, setGroutGapId] = useState<string>('1/8');
  
  // Customizable advanced states
  const [wastagePercent, setWastagePercent] = useState<number>(10);
  const [pricePerSqFt, setPricePerSqFt] = useState<number>(8.50);
  const [customSqFtPerBox, setCustomSqFtPerBox] = useState<string>('');
  
  // Expandable advanced specs
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  // Apply specs on mount if loaded from inspiration presets
  useEffect(() => {
    try {
      const presetStr = sessionStorage.getItem('tile_alliance_preset');
      if (presetStr) {
        const preset = JSON.parse(presetStr);
        if (preset.tileSizeId) setTileSizeId(preset.tileSizeId);
        if (preset.groutGapId) setGroutGapId(preset.groutGapId);
        if (preset.surfaceType) setSurfaceType(preset.surfaceType as SurfaceType);
        
        // Give subtle UI feedback or expand advanced panel if custom parameters are chosen
        setRoomName(`Inspired ${preset.surfaceType} Project`);
        
        // Clear the preset from storage so it does not persist unexpectedly
        sessionStorage.removeItem('tile_alliance_preset');
      }
    } catch (err) {
      console.error('Error applying style preset:', err);
    }
  }, []);

  // Find active specification objects
  const selectedTileSize = TILE_SIZES.find(t => t.id === tileSizeId) || TILE_SIZES[1];
  const selectedGroutGap = GROUT_GAPS.find(g => g.id === groutGapId) || GROUT_GAPS[1];

  // Sync sliders range when Unit changes to keep reasonable proportions
  useEffect(() => {
    if (unit === Unit.Feet) {
      setLength(Math.round(length * 3.28084) || 12);
      setWidth(Math.round(width * 3.28084) || 10);
    } else {
      setLength(Math.round((length / 3.28084) * 2) / 2 || 3.5);
      setWidth(Math.round((width / 3.28084) * 2) / 2 || 3.0);
    }
  }, [unit]);

  // Sync default price per square foot depending on tile size
  useEffect(() => {
    switch (tileSizeId) {
      case '3x6':
        setPricePerSqFt(4.25);
        break;
      case '12x12':
        setPricePerSqFt(3.50);
        break;
      case '12x24':
        setPricePerSqFt(5.00);
        break;
      case '24x24':
        setPricePerSqFt(6.75);
        break;
      case '24x48':
        setPricePerSqFt(8.50);
        break;
      case '6x24':
        setPricePerSqFt(5.50);
        break;
      default:
        setPricePerSqFt(6.00);
    }
    // reset custom box coverage representation
    setCustomSqFtPerBox('');
  }, [tileSizeId]);

  // Perform Calculations
  const boxCoverage = customSqFtPerBox ? parseFloat(customSqFtPerBox) || selectedTileSize.coveragePerBoxSqFt : selectedTileSize.coveragePerBoxSqFt;
  
  const results = calculateEstimate({
    unit,
    length,
    width,
    tileSize: selectedTileSize,
    groutGap: selectedGroutGap,
    wastagePercent,
    pricePerSqFt,
    customSqFtPerBox: boxCoverage
  });

  const handleSave = () => {
    const finalRoomName = roomName.trim() || `${surfaceType} - ${length}${unit.toLowerCase()} x ${width}${unit.toLowerCase()}`;
    
    const newRoom: RoomEstimate = {
      id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 9),
      roomName: finalRoomName,
      surfaceType,
      unit,
      length,
      width,
      tileSizeId,
      groutGapId,
      wastagePercent,
      pricePerSqFt,
      createdAt: new Date().toISOString()
    };

    onSaveRoom(newRoom);
    setIsSaved(true);
    setTimeout(() => {
      setIsSaved(false);
    }, 3000);
  };

  const handleQuickQuote = () => {
    // Save the room first, then navigate to Contact
    handleSave();
    onNavigateToTab('contact');
  };

  return (
    <div className="space-y-6">
      
      {/* Intro Section */}
      <section className="mb-2 animate-fade-in">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[10px] bg-primary-container/20 text-primary-container border border-primary-container/30 px-2 py-0.5 rounded-full font-bold uppercase tracking-widest">
            Tiles & Slate Estimator
          </span>
        </div>
        <h2 className="font-display text-2xl font-black text-primary-container mb-1 tracking-tight sm:text-3xl">
          Professional Estimator
        </h2>
        <p className="font-sans text-sm text-on-surface-variant/80">
          Calculate materials and costs for your next premium project with precision.
        </p>
      </section>

      {/* 1. Project Details Section */}
      <section className="glass-card p-6 rounded-2xl space-y-4 shadow-sm">
        <div className="flex items-center gap-2 mb-1">
          <Sliders className="text-primary-container h-4 w-4" />
          <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Project Details
          </h3>
        </div>

        {/* Room Name Input */}
        <div className="space-y-1.5">
          <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
            Room Name / Area
          </label>
          <input
            type="text"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            className="w-full bg-surface-container-low border border-white/5 rounded-xl py-3 px-4 focus:ring-1 focus:ring-primary-container/50 focus:border-primary-container focus:outline-none transition-all text-on-surface placeholder:text-on-surface-variant/40 font-sans text-sm"
            placeholder="e.g. Master Bathroom, Kitchen Backsplash..."
          />
        </div>

        {/* Surface Type Toggle */}
        <div className="space-y-1.5">
          <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
            Surface Type
          </label>
          <div className="flex p-1 bg-surface-container-highest rounded-xl border border-white/5">
            <button
              onClick={() => setSurfaceType(SurfaceType.Floor)}
              className={`flex-1 py-2.5 text-center rounded-lg font-sans text-xs font-bold tracking-wide transition-all duration-200 cursor-pointer ${
                surfaceType === SurfaceType.Floor
                  ? 'bg-primary-container text-on-primary-container shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Floor
            </button>
            <button
              onClick={() => setSurfaceType(SurfaceType.Wall)}
              className={`flex-1 py-2.5 text-center rounded-lg font-sans text-xs font-bold tracking-wide transition-all duration-200 cursor-pointer ${
                surfaceType === SurfaceType.Wall
                  ? 'bg-primary-container text-on-primary-container shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Wall
            </button>
          </div>
        </div>
      </section>

      {/* 2. Area Dimensions Section */}
      <section className="glass-card p-6 rounded-2xl space-y-5 shadow-sm">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <Ruler className="text-primary-container h-4 w-4" />
            <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              Area Dimensions
            </h3>
          </div>
          
          {/* Unit Toggle */}
          <div className="flex items-center p-0.5 bg-surface-container-highest rounded-lg border border-white/5">
            <button
              onClick={() => setUnit(Unit.Feet)}
              className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all duration-150 cursor-pointer ${
                unit === Unit.Feet
                  ? 'bg-primary-container/20 text-primary-container border border-primary-container/20'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              FT
            </button>
            <button
              onClick={() => setUnit(Unit.Meters)}
              className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all duration-150 cursor-pointer ${
                unit === Unit.Meters
                  ? 'bg-primary-container/20 text-primary-container border border-primary-container/20'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              M
            </button>
          </div>
        </div>

        <div className="space-y-5">
          {/* Length Slider / Input */}
          <div className="space-y-2">
            <div className="flex justify-between items-end">
              <label className="font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
                Length
              </label>
              <div className="flex items-center gap-1 bg-surface-container-low border border-white/5 rounded-lg px-2.5 py-1">
                <input
                  type="number"
                  value={length}
                  min={unit === Unit.Feet ? 1 : 0.5}
                  max={unit === Unit.Feet ? 100 : 30}
                  step={unit === Unit.Feet ? 1 : 0.1}
                  onChange={(e) => setLength(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-12 bg-transparent text-right font-display text-sm font-bold text-primary-container focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-xs text-on-surface-variant/70 font-semibold lowercase">
                  {unit === Unit.Feet ? 'ft' : 'm'}
                </span>
              </div>
            </div>
            
            {/* Range Slider background gradient fill calculated dynamically */}
            <input
              type="range"
              min={unit === Unit.Feet ? 1 : 0.5}
              max={unit === Unit.Feet ? 50 : 15}
              step={unit === Unit.Feet ? 1 : 0.5}
              value={length}
              onChange={(e) => setLength(parseFloat(e.target.value))}
              style={{
                background: `linear-gradient(to right, #ffc107 0%, #ffc107 ${
                  ((length - (unit === Unit.Feet ? 1 : 0.5)) / ((unit === Unit.Feet ? 50 : 15) - (unit === Unit.Feet ? 1 : 0.5))) * 100
                }%, #333346 ${
                  ((length - (unit === Unit.Feet ? 1 : 0.5)) / ((unit === Unit.Feet ? 50 : 15) - (unit === Unit.Feet ? 1 : 0.5))) * 100
                }%, #333346 100%)`
              }}
              className="w-full"
            />
          </div>

          {/* Width Slider / Input */}
          <div className="space-y-2">
            <div className="flex justify-between items-end">
              <label className="font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
                Width
              </label>
              <div className="flex items-center gap-1 bg-surface-container-low border border-white/5 rounded-lg px-2.5 py-1">
                <input
                  type="number"
                  value={width}
                  min={unit === Unit.Feet ? 1 : 0.5}
                  max={unit === Unit.Feet ? 100 : 30}
                  step={unit === Unit.Feet ? 1 : 0.1}
                  onChange={(e) => setWidth(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-12 bg-transparent text-right font-display text-sm font-bold text-primary-container focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-xs text-on-surface-variant/70 font-semibold lowercase">
                  {unit === Unit.Feet ? 'ft' : 'm'}
                </span>
              </div>
            </div>
            
            <input
              type="range"
              min={unit === Unit.Feet ? 1 : 0.5}
              max={unit === Unit.Feet ? 50 : 15}
              step={unit === Unit.Feet ? 1 : 0.5}
              value={width}
              onChange={(e) => setWidth(parseFloat(e.target.value))}
              style={{
                background: `linear-gradient(to right, #ffc107 0%, #ffc107 ${
                  ((width - (unit === Unit.Feet ? 1 : 0.5)) / ((unit === Unit.Feet ? 50 : 15) - (unit === Unit.Feet ? 1 : 0.5))) * 100
                }%, #333346 ${
                  ((width - (unit === Unit.Feet ? 1 : 0.5)) / ((unit === Unit.Feet ? 50 : 15) - (unit === Unit.Feet ? 1 : 0.5))) * 100
                }%, #333346 100%)`
              }}
              className="w-full"
            />
          </div>
        </div>
      </section>

      {/* 3. Tile Specifications Section */}
      <section className="glass-card p-6 rounded-2xl space-y-4 shadow-sm">
        <div className="flex items-center gap-2 mb-1">
          <Grid className="text-primary-container h-4 w-4" />
          <h3 className="font-sans text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Tile Specifications
          </h3>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {/* Tile Size (in) Selection */}
          <div className="space-y-1.5">
            <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
              Tile Size (in)
            </label>
            <div className="relative">
              <select
                value={tileSizeId}
                onChange={(e) => setTileSizeId(e.target.value)}
                className="w-full bg-surface-container-low border border-white/5 rounded-xl py-3 px-4 focus:ring-1 focus:ring-primary-container focus:outline-none text-on-surface font-sans font-semibold text-xs appearance-none cursor-pointer"
              >
                {TILE_SIZES.map((t) => (
                  <option key={t.id} value={t.id} className="bg-surface-container-highest text-on-surface text-xs font-semibold py-2">
                    {t.name}
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 flex items-center pr-3.5 pointer-events-none text-on-surface-variant">
                <span className="text-[10px] font-bold">▼</span>
              </div>
            </div>
          </div>

          {/* Grout Gap Selection */}
          <div className="space-y-1.5">
            <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
              Grout Gap
            </label>
            <div className="relative">
              <select
                value={groutGapId}
                onChange={(e) => setGroutGapId(e.target.value)}
                className="w-full bg-surface-container-low border border-white/5 rounded-xl py-3 px-4 focus:ring-1 focus:ring-primary-container focus:outline-none text-on-surface font-sans font-semibold text-xs appearance-none cursor-pointer"
              >
                {GROUT_GAPS.map((g) => (
                  <option key={g.id} value={g.id} className="bg-surface-container-highest text-on-surface text-xs font-semibold py-2">
                    {g.name}
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 flex items-center pr-3.5 pointer-events-none text-on-surface-variant">
                <span className="text-[10px] font-bold">▼</span>
              </div>
            </div>
          </div>
        </div>

        {/* Advanced Specifications (Expandable) */}
        <div className="pt-2">
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex items-center gap-1 text-[11px] font-extrabold text-primary-container/80 hover:text-primary-container uppercase tracking-wider transition-all duration-150 cursor-pointer ml-1"
          >
            <span className="text-xs">{showAdvanced ? '▼' : '►'}</span> Adjust Advanced Parameters (Wastage / Pricing)
          </button>

          {showAdvanced && (
            <div className="mt-4 p-4 rounded-xl bg-surface-container-lowest/80 border border-white/5 space-y-4 animate-fade-in">
              <div className="grid grid-cols-2 gap-4">
                {/* Wastage slider */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center px-1">
                    <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase">
                      Wastage %
                    </label>
                    <span className="text-xs font-bold text-primary-container">
                      {wastagePercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="30"
                    step="5"
                    value={wastagePercent}
                    onChange={(e) => setWastagePercent(parseInt(e.target.value))}
                    style={{
                      background: `linear-gradient(to right, #ffc107 0%, #ffc107 ${
                        (wastagePercent / 30) * 100
                      }%, #333346 ${(wastagePercent / 30) * 100}%, #333346 100%)`
                    }}
                    className="w-full"
                  />
                </div>

                {/* Price per sq ft */}
                <div className="space-y-1.5">
                  <label className="block font-sans text-[10px] font-bold text-on-surface-variant uppercase ml-1">
                    Price per {unit === Unit.Feet ? 'Sq Ft' : 'Sq M'}
                  </label>
                  <div className="flex items-center gap-1 bg-surface-container-low border border-white/5 rounded-xl px-3 py-2">
                    <span className="text-xs text-on-surface-variant font-bold">$</span>
                    <input
                      type="number"
                      value={pricePerSqFt}
                      step="0.25"
                      min="0.1"
                      onChange={(e) => setPricePerSqFt(Math.max(0.1, parseFloat(e.target.value) || 0))}
                      className="w-full bg-transparent text-left font-sans text-xs font-bold text-primary-container focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Box coverage tuning */}
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5 col-span-2">
                  <label className="block font-sans text-[10px] font-bold text-on-surface-variant uppercase ml-1">
                    Box Coverage (Sq Ft)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      placeholder={`Default (${selectedTileSize.coveragePerBoxSqFt} sq ft)`}
                      value={customSqFtPerBox}
                      onChange={(e) => setCustomSqFtPerBox(e.target.value)}
                      className="flex-1 bg-surface-container-low border border-white/5 rounded-xl py-2 px-3 text-xs text-primary-container font-semibold placeholder:text-on-surface-variant/30 focus:outline-none"
                    />
                    <button
                      onClick={() => setCustomSqFtPerBox('')}
                      disabled={!customSqFtPerBox}
                      className="p-2 rounded-xl bg-surface-container-high border border-white/5 text-on-surface-variant/60 hover:text-on-surface disabled:opacity-30 cursor-pointer"
                      title="Reset to default"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="text-[10px] text-on-surface-variant/50 leading-normal ml-1">
                    Each box typically contains {selectedTileSize.piecesPerBox} tiles covering {selectedTileSize.coveragePerBoxSqFt} sq ft. Adjust this to match your box packaging.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Calculations (Dynamic Card) */}
      <section className="bg-primary-container text-on-primary-container rounded-3xl p-6 shadow-glow relative overflow-hidden group border border-primary-container/20">
        
        {/* Background Decorative Icon */}
        <div className="absolute -right-12 -top-12 opacity-10 group-hover:scale-110 transition-transform duration-700 pointer-events-none select-none">
          <Grid className="text-[160px] h-40 w-40" />
        </div>

        <h3 className="font-sans text-xs font-black uppercase tracking-widest text-on-primary-container/60 mb-4 relative z-10">
          Calculations
        </h3>

        <div className="grid grid-cols-2 gap-6 relative z-10">
          
          {/* Total Area */}
          <div className="space-y-1">
            <p className="font-sans text-[10px] font-extrabold text-on-primary-container/80 uppercase tracking-wider">
              Total Area
            </p>
            <p className="font-display text-2xl font-black">
              {unit === Unit.Feet ? (
                <span>{formatNumber(results.roomAreaSqFt)} sq ft</span>
              ) : (
                <span>{formatNumber(results.roomAreaSqM)} sq m</span>
              )}
            </p>
          </div>

          {/* Tiles Needed / Boxes */}
          <div className="space-y-1">
            <p className="font-sans text-[10px] font-extrabold text-on-primary-container/80 uppercase tracking-wider">
              Tiles Needed
            </p>
            <p className="font-display text-2xl font-black">
              {results.boxesNeeded} Boxes
            </p>
            <p className="font-sans text-[11px] text-on-primary-container/70">
              ({results.individualTilesCount} individual tiles)
            </p>
          </div>

          {/* Wastage Line Buffer */}
          <div className="space-y-1 col-span-2 pt-3.5 border-t border-on-primary-container/10">
            <p className="font-sans text-[10px] font-extrabold text-on-primary-container/80 uppercase tracking-wider">
              Wastage ({wastagePercent}%) Included
            </p>
            <p className="font-sans text-sm font-semibold text-on-primary-container">
              {unit === Unit.Feet ? (
                <span>+{formatNumber(results.bufferAreaSqFt)} sq ft buffer</span>
              ) : (
                <span>+{formatNumber(results.bufferAreaSqM)} sq m buffer</span>
              )}
            </p>
          </div>

        </div>
      </section>

      {/* 5. Estimation & Actions */}
      <section className="space-y-4 pt-3">
        
        {/* Estimated Cost Line */}
        <div className="flex justify-between items-center px-2">
          <span className="font-display text-sm font-bold text-on-surface-variant uppercase tracking-wider">
            Estimated Total Cost
          </span>
          <span className="font-display text-2xl font-black text-primary-container">
            {formatCurrency(results.totalCost)}
          </span>
        </div>

        {/* Buttons Group */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          
          {/* Save to Portfolio Project List */}
          <button
            onClick={handleSave}
            className={`w-full py-4 px-6 rounded-full font-display text-xs font-extrabold uppercase tracking-widest flex items-center justify-center gap-2 transition-all duration-300 border cursor-pointer active:scale-95 ${
              isSaved
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                : 'bg-surface-container-highest text-primary-container border-white/5 hover:bg-white/5'
            }`}
          >
            {isSaved ? (
              <>
                <Check className="h-4 w-4 animate-bounce" />
                Room Saved!
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save to Project
              </>
            )}
          </button>

          {/* Direct Quote button */}
          <button
            onClick={handleQuickQuote}
            className="w-full bg-primary-container text-on-primary-container py-4 px-6 rounded-full font-display text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg active:scale-95 hover:bg-primary-container/90 transition-all duration-200 cursor-pointer"
          >
            Request Quote
            <ArrowRight className="h-4 w-4 animate-pulse" />
          </button>
        </div>

        {/* Bottom Disclaimer */}
        <p className="text-center font-sans text-[11px] text-on-surface-variant/40 max-w-[280px] mx-auto leading-relaxed">
          Prices are estimates only and exclude professional installation, freight, prep work, and local taxes.
        </p>

      </section>

    </div>
  );
}
