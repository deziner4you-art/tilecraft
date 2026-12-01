/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Send, CheckCircle2, User, Mail, Phone, Calendar, MessageSquare, ClipboardList, RefreshCw, LayoutGrid } from 'lucide-react';
import { RoomEstimate } from '../types';
import { TILE_SIZES, GROUT_GAPS } from '../data';
import { calculateEstimate, formatCurrency, formatNumber } from '../utils';

interface ContactTabProps {
  savedRooms: RoomEstimate[];
  onClearRooms: () => void;
  onNavigateToTab: (tab: string) => void;
}

export default function ContactTab({ savedRooms, onClearRooms, onNavigateToTab }: ContactTabProps) {
  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [startDate, setStartDate] = useState('');
  const [notes, setNotes] = useState('');
  
  // Submit state
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [referenceId, setReferenceId] = useState('');

  // Calculate cumulative summary of quote items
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      return;
    }

    setSubmitting(true);
    
    // Simulate API Submission
    setTimeout(() => {
      const generatedRefId = `TA-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
      setReferenceId(generatedRefId);
      setSubmitting(false);
      setIsSubmitted(true);
    }, 1200);
  };

  const handleReset = () => {
    onClearRooms();
    setFullName('');
    setEmail('');
    setPhone('');
    setStartDate('');
    setNotes('');
    setIsSubmitted(false);
    onNavigateToTab('calculator');
  };

  if (isSubmitted) {
    return (
      <div className="glass-card rounded-3xl p-8 text-center space-y-6 shadow-glow border border-primary-container/20 animate-fade-in">
        <div className="mx-auto w-16 h-16 rounded-full bg-primary-container/10 flex items-center justify-center border border-primary-container/30 text-primary-container">
          <CheckCircle2 className="h-9 w-9 animate-bounce" />
        </div>

        <div className="space-y-2">
          <h3 className="font-display font-black text-xl text-primary-container uppercase tracking-tight">
            Quote Requested!
          </h3>
          <p className="font-sans text-xs text-on-surface-variant/70 uppercase font-black tracking-widest">
            Reference ID: {referenceId}
          </p>
          <div className="h-px bg-white/5 max-w-xs mx-auto my-4" />
          <p className="font-sans text-xs text-on-surface-variant/80 max-w-sm mx-auto leading-relaxed">
            Thank you, <span className="text-on-surface font-bold">{fullName}</span>. Your tile cost estimate of{' '}
            <span className="text-primary-container font-black">{formatCurrency(totalCost || 1450.00)}</span> for{' '}
            <span className="text-on-surface font-bold">
              {savedRooms.length > 0 ? `${savedRooms.length} room(s)` : 'your custom room'}
            </span>{' '}
            has been sent to our estimation desk.
          </p>
        </div>

        {/* Breakdown box */}
        <div className="bg-surface-container-low border border-white/5 p-4 rounded-2xl max-w-xs mx-auto text-left text-xs space-y-2">
          <p className="font-bold text-[10px] text-on-surface-variant/50 uppercase tracking-widest">
            Submission Details
          </p>
          <div className="grid grid-cols-2 gap-y-1.5 font-semibold text-on-surface-variant">
            <span>Name:</span>
            <span className="text-on-surface text-right truncate">{fullName}</span>
            <span>Contact:</span>
            <span className="text-on-surface text-right truncate">{email}</span>
            {phone && (
              <>
                <span>Phone:</span>
                <span className="text-on-surface text-right">{phone}</span>
              </>
            )}
            {startDate && (
              <>
                <span>Preferred Date:</span>
                <span className="text-on-surface text-right">{startDate}</span>
              </>
            )}
          </div>
        </div>

        <p className="font-sans text-[11px] text-on-surface-variant/50 max-w-xs mx-auto leading-relaxed">
          Our Master Tile Estimator will review your specifications and contact you shortly to schedule your on-site assessment and finalize structural prep details.
        </p>

        <button
          onClick={handleReset}
          className="w-full bg-primary-container text-on-primary-container py-3.5 px-6 rounded-full font-display text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg cursor-pointer hover:bg-primary-container/90 transition-all active:scale-95"
        >
          <RefreshCw className="h-4 w-4" />
          Start New Estimate
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* Tab Intro */}
      <section className="mb-2 animate-fade-in">
        <h2 className="font-display text-2xl font-black text-primary-container tracking-tight sm:text-3xl">
          Request Estimate Quote
        </h2>
        <p className="font-sans text-sm text-on-surface-variant/80">
          Provide your details to submit your measurements directly to the Tile Alliance artisan desk.
        </p>
      </section>

      {/* Quote Items Sticky breakdown */}
      {savedRooms.length > 0 ? (
        <section className="bg-primary-container/10 border border-primary-container/20 rounded-2xl p-5 space-y-3 shadow-sm flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary-container/10 border border-primary-container/20 text-primary-container">
            <ClipboardList className="h-6 w-6" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-display font-extrabold text-sm text-primary-container uppercase tracking-wider">
              Selected estimate details
            </h4>
            <p className="text-xs text-on-surface font-semibold mt-0.5">
              {savedRooms.length} Room(s) • {formatNumber(totalAreaSqFt)} sq ft ({totalBoxes} Boxes)
            </p>
            <p className="text-[11px] text-on-surface-variant/60 font-semibold truncate">
              {savedRooms.map(r => r.roomName).join(', ')}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-on-surface-variant/50 uppercase font-bold">Total Cost</p>
            <p className="font-display font-black text-base text-primary-container">
              {formatCurrency(totalCost)}
            </p>
          </div>
        </section>
      ) : (
        /* Standalone Quick Quote Disclaimer */
        <section className="bg-surface-container-high/40 border border-white/5 rounded-2xl p-4 text-xs text-on-surface-variant/70 leading-relaxed flex items-center gap-3">
          <div className="p-2 rounded-lg bg-surface-container-low text-primary-container border border-white/5">
            <LayoutGrid className="h-5 w-5" />
          </div>
          <div>
            <p className="font-bold text-on-surface text-xs mb-0.5">Quick Quote Mode</p>
            You haven't saved any custom rooms to your project. You can still submit this form, and we'll contact you for a general consultation. Or go back to save rooms!
          </div>
        </section>
      )}

      {/* Contact Form Details */}
      <section className="glass-card p-6 rounded-2xl shadow-sm border border-white/5">
        <form onSubmit={handleSubmit} className="space-y-4">
          
          {/* Full Name */}
          <div className="space-y-1.5">
            <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
              Full Name *
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 flex items-center pl-4 text-on-surface-variant/40 pointer-events-none">
                <User className="h-4 w-4" />
              </div>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-surface-container-low border border-white/5 rounded-xl py-3 pl-11 pr-4 focus:ring-1 focus:ring-primary-container focus:outline-none transition-all text-on-surface text-sm font-semibold"
                placeholder="e.g. Alexis Carter"
              />
            </div>
          </div>

          {/* Email Address */}
          <div className="space-y-1.5">
            <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
              Email Address *
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 flex items-center pl-4 text-on-surface-variant/40 pointer-events-none">
                <Mail className="h-4 w-4" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-surface-container-low border border-white/5 rounded-xl py-3 pl-11 pr-4 focus:ring-1 focus:ring-primary-container focus:outline-none transition-all text-on-surface text-sm font-semibold"
                placeholder="alexis@example.com"
              />
            </div>
          </div>

          {/* Phone Number */}
          <div className="space-y-1.5">
            <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
              Phone Number
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 flex items-center pl-4 text-on-surface-variant/40 pointer-events-none">
                <Phone className="h-4 w-4" />
              </div>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-surface-container-low border border-white/5 rounded-xl py-3 pl-11 pr-4 focus:ring-1 focus:ring-primary-container focus:outline-none transition-all text-on-surface text-sm font-semibold"
                placeholder="(555) 000-0000"
              />
            </div>
          </div>

          {/* Preferred Installation Date */}
          <div className="space-y-1.5">
            <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
              Preferred Start Date
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 flex items-center pl-4 text-on-surface-variant/40 pointer-events-none">
                <Calendar className="h-4 w-4" />
              </div>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-surface-container-low border border-white/5 rounded-xl py-3 pl-11 pr-4 focus:ring-1 focus:ring-primary-container focus:outline-none transition-all text-on-surface text-sm font-semibold"
              />
            </div>
          </div>

          {/* Special Instructions Notes */}
          <div className="space-y-1.5">
            <label className="block font-sans text-[11px] font-bold text-on-surface-variant uppercase ml-1">
              Special Instructions / Project Notes
            </label>
            <div className="relative">
              <div className="absolute top-3.5 left-4 text-on-surface-variant/40 pointer-events-none">
                <MessageSquare className="h-4 w-4" />
              </div>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                className="w-full bg-surface-container-low border border-white/5 rounded-xl py-3 pl-11 pr-4 focus:ring-1 focus:ring-primary-container focus:outline-none transition-all text-on-surface text-sm font-semibold resize-none"
                placeholder="Tell us about your project specifics: e.g. Subfloor condition, tile brand name, preferred trims/transitions..."
              />
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-primary-container text-on-primary-container py-4 px-6 rounded-full font-display text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg hover:bg-primary-container/90 transition-all duration-150 cursor-pointer disabled:opacity-50 active:scale-95"
          >
            {submitting ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Transmitting request...
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Submit Quote Request
              </>
            )}
          </button>
        </form>
      </section>

      {/* Info Notice card */}
      <section className="text-center font-sans text-[11px] text-on-surface-variant/40 max-w-[280px] mx-auto leading-relaxed">
        By submitting your measurements, you request a custom material and labor evaluation. Tile Alliance respect your privacy.
      </section>

    </div>
  );
}
