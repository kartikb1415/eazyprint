import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
}

export function Logo({ size = 'md', showTagline = false }: LogoProps) {
  const iconSizes = {
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
    xl: 'w-24 h-24',
  };

  const textSizes = {
    sm: 'text-xl',
    md: 'text-2xl',
    lg: 'text-3xl',
    xl: 'text-4xl',
  };

  return (
    <div className="flex flex-col items-center select-none">
      <div className="flex items-center gap-3">
        {/* Animated Brand Icon */}
        <div className={`relative ${iconSizes[size]} rounded-2xl bg-gradient-to-tr from-blue-600 via-blue-500 to-indigo-600 p-0.5 shadow-lg shadow-blue-500/25 flex items-center justify-center transform transition-transform hover:scale-105`}>
          <div className="w-full h-full bg-white dark:bg-slate-900 rounded-[14px] flex items-center justify-center relative overflow-hidden">
            {/* Background subtle sheet accent */}
            <div className="absolute inset-0 bg-blue-50 dark:bg-blue-950/40 opacity-70" />
            
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              className="w-2/3 h-2/3 text-blue-600 dark:text-blue-400 relative z-10"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {/* Printer base */}
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" rx="1" />
              {/* Paper feed indicator */}
              <line x1="9" y1="17" x2="15" y2="17" stroke="currentColor" strokeWidth="2.5" />
              <line x1="9" y1="19" x2="13" y2="19" stroke="currentColor" strokeWidth="2" />
            </svg>

            {/* Glowing fast dot */}
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" />
          </div>
        </div>

        {/* Brand Text */}
        <div className="text-left">
          <span className={`font-black tracking-tight ${textSizes[size]} text-slate-900 dark:text-white flex items-baseline`}>
            Eazy<span className="text-blue-600 dark:text-blue-400 font-extrabold">Print</span>
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500 ml-0.5" />
          </span>
        </div>
      </div>

      {showTagline && (
        <p className="mt-2 text-xs md:text-sm font-medium text-slate-500 dark:text-slate-400 text-center tracking-wide">
          Print & Xerox • Faster, Smarter, Nearby 🇮🇳
        </p>
      )}
    </div>
  );
}
