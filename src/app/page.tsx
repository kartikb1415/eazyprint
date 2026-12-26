'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Logo } from '@/components/ui/Logo';
import { MobileShell } from '@/components/layout/MobileShell';
import { Loader2 } from 'lucide-react';

export default function SplashScreen() {
  const router = useRouter();
  const { user, profile, isLoading } = useAuth();
  const [statusMessage, setStatusMessage] = useState('Initializing EazyPrint...');

  useEffect(() => {
    if (isLoading) return;

    const timer = setTimeout(() => {
      if (user) {
        setStatusMessage('Welcome back! Restoring your session...');
        if (!profile?.role) {
          router.replace('/auth/role');
        } else if (!profile?.full_name) {
          router.replace('/auth/profile');
        } else if (profile.role === 'customer') {
          router.replace('/customer');
        } else {
          router.replace('/shop');
        }
      } else {
        router.replace('/welcome');
      }
    }, 900); // Brief splash presentation

    return () => clearTimeout(timer);
  }, [user, profile, isLoading, router]);

  return (
    <MobileShell hideHeader>
      <div className="flex-1 flex flex-col items-center justify-between p-8 text-center bg-gradient-to-b from-blue-50/50 via-white to-slate-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
        <div className="w-full pt-8" />

        <div className="flex flex-col items-center animate-fade-in">
          <Logo size="xl" showTagline />

          <div className="mt-12 flex flex-col items-center gap-3">
            <Loader2 className="w-7 h-7 text-blue-600 dark:text-blue-400 animate-spin" />
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tracking-wide uppercase">
              {statusMessage}
            </p>
          </div>
        </div>

        {/* Footer India badge */}
        <div className="pb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800/80 text-[11px] font-medium text-slate-600 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60">
            <span>🇮🇳 Built for Indian Xerox & Print Shops</span>
          </div>
        </div>
      </div>
    </MobileShell>
  );
}
