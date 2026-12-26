'use client';

import React from 'react';
import { MapPin, Navigation, Compass, X } from 'lucide-react';
import { AREA_PRESETS } from '@/lib/shopsService';
import { UserCoordinates } from '@/lib/types';

interface LocationPermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAllowLocation: () => void;
  onSelectPreset: (coords: UserCoordinates) => void;
  isLoading: boolean;
  error?: string | null;
}

export function LocationPermissionModal({
  isOpen,
  onClose,
  onAllowLocation,
  onSelectPreset,
  isLoading,
  error,
}: LocationPermissionModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Compass className="w-6 h-6 animate-pulse" />
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white">
            Find Xerox Shops Near You 📍
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            We use your location to calculate exact walking distances, find shops within 500m to 5km, and sort Xerox shops by nearest first.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 text-xs font-medium">
            {error}
          </div>
        )}

        {/* Primary Action */}
        <button
          onClick={onAllowLocation}
          disabled={isLoading}
          className="w-full py-3.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-sm shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
        >
          <Navigation className="w-4 h-4" />
          <span>{isLoading ? 'Detecting Location...' : 'Use My Current Location'}</span>
        </button>

        {/* Manual Area Selection */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
            Or Choose Popular Area:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {AREA_PRESETS.map((preset) => (
              <button
                key={preset.name}
                onClick={() =>
                  onSelectPreset({
                    latitude: preset.lat,
                    longitude: preset.lng,
                    areaName: preset.name,
                    source: 'preset',
                  })
                }
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-400 bg-slate-50 dark:bg-slate-800/60 text-left text-xs transition group"
              >
                <div className="font-bold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 line-clamp-1">
                  {preset.name}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  PIN: {preset.pincode}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
