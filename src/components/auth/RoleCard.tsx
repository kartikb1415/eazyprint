'use client';

import React from 'react';
import { UserRole } from '@/lib/types';
import { FileText, Printer, CheckCircle2, ArrowRight } from 'lucide-react';

interface RoleCardProps {
  role: UserRole;
  selected: boolean;
  onSelect: (role: UserRole) => void;
  title: string;
  tagline: string;
  description: string;
  bullets: string[];
}

export function RoleCard({
  role,
  selected,
  onSelect,
  title,
  tagline,
  description,
  bullets,
}: RoleCardProps) {
  const isCustomer = role === 'customer';

  return (
    <button
      type="button"
      onClick={() => onSelect(role)}
      className={`w-full text-left p-5 rounded-3xl border-2 transition-all relative select-none flex flex-col justify-between group active:scale-[0.99] ${
        selected
          ? 'border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 shadow-lg shadow-blue-500/10 ring-2 ring-blue-500/20'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700 shadow-sm'
      }`}
    >
      {/* Top row: Icon + check indicator */}
      <div className="flex items-start justify-between mb-4">
        <div
          className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors ${
            selected
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 group-hover:bg-blue-100 dark:group-hover:bg-blue-950/60 group-hover:text-blue-600'
          }`}
        >
          {isCustomer ? <FileText className="w-7 h-7" /> : <Printer className="w-7 h-7" />}
        </div>

        <div className="flex items-center gap-1.5">
          {selected ? (
            <span className="flex items-center gap-1 bg-blue-600 text-white text-xs font-bold px-2.5 py-1 rounded-full shadow-sm">
              <CheckCircle2 className="w-3.5 h-3.5" /> Selected
            </span>
          ) : (
            <span className="w-6 h-6 rounded-full border-2 border-slate-300 dark:border-slate-700 group-hover:border-slate-400" />
          )}
        </div>
      </div>

      {/* Title & Tagline */}
      <div className="mb-3">
        <span className="text-[11px] font-bold tracking-wider uppercase text-blue-600 dark:text-blue-400">
          {tagline}
        </span>
        <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
          {title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
          {description}
        </p>
      </div>

      {/* Bullet features */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
        {bullets.map((bullet, idx) => (
          <div key={idx} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            <span>{bullet}</span>
          </div>
        ))}
      </div>
    </button>
  );
}
