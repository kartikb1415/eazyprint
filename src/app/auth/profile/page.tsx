'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { AvatarPicker } from '@/components/auth/AvatarPicker';
import { useAuth } from '@/context/AuthContext';
import { ArrowRight, Loader2, AlertCircle, User, Mail, Store } from 'lucide-react';

export default function ProfileSetupPage() {
  const router = useRouter();
  const { profile, updateProfile } = useAuth();

  const isShopOwner = profile?.role === 'shop_owner';

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [shopName, setShopName] = useState(profile?.shop_name || '');
  const [avatarUrl, setAvatarUrl] = useState(
    profile?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || fullName.trim().length < 2) {
      setErrorMessage('Please enter your full name (minimum 2 characters).');
      return;
    }

    if (isShopOwner && !shopName.trim()) {
      setErrorMessage('Please enter your shop or business name.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await updateProfile({
        full_name: fullName.trim(),
        email: email.trim() || null,
        avatar_url: avatarUrl,
        shop_name: isShopOwner ? shopName.trim() : null,
      });

      // Navigate to corresponding dashboard
      if (isShopOwner) {
        router.replace('/shop');
      } else {
        router.replace('/customer');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to complete profile setup.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <MobileShell
      headerTitle="Profile Setup"
      showBack
      onBack={() => router.push('/auth/role')}
    >
      <div className="flex-1 flex flex-col justify-between p-6">
        <div>
          {/* Header */}
          <div className="text-center mb-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              {isShopOwner ? 'Set Up Your Store Profile' : 'Set Up Your Profile'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isShopOwner
                ? 'Customers will see your store name when choosing a Xerox shop.'
                : 'Print shops will identify your orders with this name.'}
            </p>
          </div>

          {/* Avatar selector */}
          <AvatarPicker
            selectedUrl={avatarUrl}
            onSelect={setAvatarUrl}
            role={profile?.role}
          />

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5 mt-2">
            {/* Full Name (Required) */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-500/10">
                <div className="pl-3.5 text-slate-400">
                  <User className="w-5 h-5" />
                </div>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder={isShopOwner ? 'e.g. Ramesh Kumar' : 'e.g. Priya Sharma'}
                  className="w-full px-3 py-3.5 text-sm font-medium text-slate-900 dark:text-white bg-transparent outline-none placeholder:text-slate-400"
                  required
                />
              </div>
            </div>

            {/* Shop Name (For Shop Owner) */}
            {isShopOwner && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Print / Xerox Shop Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-500/10">
                  <div className="pl-3.5 text-slate-400">
                    <Store className="w-5 h-5" />
                  </div>
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => {
                      setShopName(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="e.g. Sri Balaji Xerox & Stationers"
                    className="w-full px-3 py-3.5 text-sm font-medium text-slate-900 dark:text-white bg-transparent outline-none placeholder:text-slate-400"
                    required
                  />
                </div>
              </div>
            )}

            {/* Email (Optional) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                  Email Address
                </label>
                <span className="text-[11px] text-slate-400">Optional</span>
              </div>
              <div className="relative flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-500/10">
                <div className="pl-3.5 text-slate-400">
                  <Mail className="w-5 h-5" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your.email@gmail.com"
                  className="w-full px-3 py-3.5 text-sm font-medium text-slate-900 dark:text-white bg-transparent outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="font-medium">{errorMessage}</span>
              </div>
            )}
          </form>
        </div>

        {/* Complete Setup CTA */}
        <div className="pt-6">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || !fullName.trim()}
            className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Saving Profile...</span>
              </>
            ) : (
              <>
                <span>Complete Setup</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
