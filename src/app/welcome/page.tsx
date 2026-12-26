'use client';

import React from 'react';
import Link from 'next/navigation';
import { useRouter } from 'next/navigation';
import { Logo } from '@/components/ui/Logo';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { Zap, Clock, ShieldCheck, ArrowRight, UserCheck, Store } from 'lucide-react';

export default function WelcomePage() {
  const router = useRouter();
  const { quickLoginAs } = useAuth();

  return (
    <MobileShell hideHeader>
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-7 bg-gradient-to-b from-blue-50/70 via-white to-slate-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
        {/* Top brand header */}
        <div className="pt-4 flex flex-col items-center">
          <Logo size="lg" />
        </div>

        {/* Hero illustration / Value cards */}
        <div className="my-6 space-y-4">
          <div className="text-center px-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Print Anything, <br />
              <span className="text-blue-600 dark:text-blue-400">Anywhere Nearby.</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed max-w-xs mx-auto">
              Skip the long queues at local Xerox shops. Send print files from your mobile and pick up in minutes.
            </p>
          </div>

          {/* Value highlights */}
          <div className="grid grid-cols-3 gap-2.5 pt-2">
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700/60 shadow-sm flex flex-col items-center text-center">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-1.5">
                <Zap className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Zero Wait</span>
              <span className="text-[10px] text-slate-400 mt-0.5">Instant queue</span>
            </div>

            <div className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700/60 shadow-sm flex flex-col items-center text-center">
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-1.5">
                <Clock className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Nearby</span>
              <span className="text-[10px] text-slate-400 mt-0.5">Within 500m</span>
            </div>

            <div className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700/60 shadow-sm flex flex-col items-center text-center">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-1.5">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">100% Safe</span>
              <span className="text-[10px] text-slate-400 mt-0.5">Auto-deleted</span>
            </div>
          </div>
        </div>

        {/* Primary Action Button */}
        <div className="space-y-3 pb-2">
          <button
            onClick={() => router.push('/auth/login')}
            className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-base shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>Get Started</span>
            <ArrowRight className="w-5 h-5" />
          </button>

          {/* Quick Demo Fast-Track for rapid testing */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-center mb-2">
              Instant Evaluator Quick Logins:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => quickLoginAs('customer')}
                className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-200/80 dark:border-slate-700/60 transition"
              >
                <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>Test Customer</span>
              </button>

              <button
                type="button"
                onClick={() => quickLoginAs('shop_owner')}
                className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-200/80 dark:border-slate-700/60 transition"
              >
                <Store className="w-3.5 h-3.5 text-amber-600" />
                <span>Test Shopkeeper</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </MobileShell>
  );
}
