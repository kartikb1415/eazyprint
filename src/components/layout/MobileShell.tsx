'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { Moon, Sun, Smartphone, ShieldCheck, Sparkles, Bell } from 'lucide-react';
import { useRealtimeNotifications } from '@/lib/useRealtime';
import { NotificationCenterModal } from '@/components/notifications/NotificationCenterModal';

interface MobileShellProps {
  children: React.ReactNode;
  headerTitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  hideHeader?: boolean;
}

export function MobileShell({
  children,
  headerTitle,
  showBack = false,
  onBack,
  hideHeader = false,
}: MobileShellProps) {
  const { user, isDemoMode, setDemoMode } = useAuth();
  const [isDark, setIsDark] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);

  const { notifications, unreadCount, markAllAsRead } = useRealtimeNotifications(user?.id);

  useEffect(() => {
    // Check initial system or stored theme
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('eazyprint_theme');
      if (stored === 'dark' || (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        setIsDark(true);
        document.documentElement.classList.add('dark');
      } else {
        setIsDark(false);
        document.documentElement.classList.remove('dark');
      }
    }
  }, []);

  const toggleDarkMode = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('eazyprint_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('eazyprint_theme', 'light');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col justify-center items-center p-0 sm:p-4 md:p-6 transition-colors duration-200">
      {/* Outer ambient glow on desktop */}
      <div className="w-full max-w-[430px] min-h-screen sm:min-h-[844px] bg-white dark:bg-slate-900 sm:rounded-[36px] shadow-2xl sm:border sm:border-slate-200/80 dark:sm:border-slate-800/80 flex flex-col overflow-hidden relative transition-all">
        {/* Top utility bar */}
        <div className="bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-100 dark:border-slate-800/60 px-4 py-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 select-none z-20">
          <div className="flex items-center gap-1.5 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-slate-700 dark:text-slate-300">EazyPrint</span>
            <span className="text-[10px] bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
              Phase 1
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Demo mode badge/toggle */}
            <button
              onClick={() => setDemoMode(!isDemoMode)}
              title={isDemoMode ? 'Running in Quick Demo Mode (Instant OTP 123456)' : 'Running with Supabase Auth'}
              className={`flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-all ${
                isDemoMode
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 ring-1 ring-amber-300/60'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 ring-1 ring-emerald-300/60'
              }`}
            >
              {isDemoMode ? <Sparkles className="w-3 h-3 text-amber-600" /> : <ShieldCheck className="w-3 h-3 text-emerald-600" />}
              {isDemoMode ? 'Demo OTP' : 'Supabase'}
            </button>

            {/* In-app Notification Bell */}
            <button
              onClick={() => setShowNotifs(true)}
              className="relative p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              aria-label="View notifications"
              title="Notifications"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-blue-600 text-white rounded-full text-[9px] font-black flex items-center justify-center animate-pulse">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Dark mode toggle */}
            <button
              onClick={toggleDarkMode}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
            </button>
          </div>
        </div>

        {/* In-App Notification Center Modal */}
        <NotificationCenterModal
          isOpen={showNotifs}
          onClose={() => setShowNotifs(false)}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkAllRead={markAllAsRead}
        />

        {/* Optional Page Header */}
        {!hideHeader && headerTitle && (
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3 bg-white dark:bg-slate-900 sticky top-0 z-10">
            {showBack && onBack && (
              <button
                onClick={onBack}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition"
                aria-label="Go back"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            )}
            <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">{headerTitle}</h1>
          </div>
        )}

        {/* Content area */}
        <div className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden relative">
          {children}
        </div>
      </div>
    </div>
  );
}
