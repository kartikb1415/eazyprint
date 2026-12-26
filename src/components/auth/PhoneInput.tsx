'use client';

import React from 'react';
import { Phone, X } from 'lucide-react';

interface PhoneInputProps {
  value: string; // 10-digit raw number
  onChange: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

export function PhoneInput({ value, onChange, disabled = false, autoFocus = true }: PhoneInputProps) {
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Keep only numbers and max 10 digits
    const cleaned = e.target.value.replace(/\D/g, '').slice(0, 10);
    onChange(cleaned);
  };

  const handleClear = () => {
    onChange('');
  };

  // Format as 5 digits + space + 5 digits for readability (e.g., 98765 43210)
  const formatDisplay = (digits: string) => {
    if (digits.length <= 5) return digits;
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  };

  return (
    <div className="w-full">
      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-2">
        Mobile Number (India)
      </label>

      <div className="relative flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 transition-all focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 shadow-sm">
        {/* Country code prefix */}
        <div className="flex items-center gap-2 pl-3.5 pr-2.5 py-3.5 border-r border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold select-none bg-slate-50 dark:bg-slate-800/40 rounded-l-[14px]">
          <span className="text-xl" role="img" aria-label="India flag">🇮🇳</span>
          <span className="text-base tracking-tight font-semibold">+91</span>
        </div>

        {/* Input */}
        <input
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          value={value}
          onChange={handleInputChange}
          disabled={disabled}
          autoFocus={autoFocus}
          placeholder="Enter 10-digit number"
          className="flex-1 px-3.5 py-3.5 text-lg font-semibold tracking-wider text-slate-900 dark:text-white bg-transparent outline-none placeholder:text-slate-400 placeholder:font-normal placeholder:tracking-normal disabled:opacity-50"
        />

        {/* Action icons / Clear */}
        <div className="pr-3 flex items-center gap-1">
          {value.length > 0 && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              aria-label="Clear input"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {value.length === 10 && (
            <div className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs">
              ✓
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
        <span>Enter 10-digit mobile number</span>
        <span className={value.length === 10 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : ''}>
          {value.length}/10 digits
        </span>
      </div>
    </div>
  );
}
