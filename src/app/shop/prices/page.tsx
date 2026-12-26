'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { ShopsService, DEFAULT_PRICE_ITEMS } from '@/lib/shopsService';
import { ShopPriceItem } from '@/lib/types';
import { IndianRupee, Save, ArrowLeft, CheckCircle2, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { requestAndRegisterNotifications } from '@/lib/notifications';

export default function ShopPricesPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [shopId, setShopId] = useState<string | null>(null);
  const [prices, setPrices] = useState<ShopPriceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function loadPrices() {
      if (!user) return;
      const shop = await ShopsService.getOwnerShop(user.id);
      if (shop) {
        setShopId(shop.id);
        if (shop.prices && shop.prices.length > 0) {
          setPrices(shop.prices);
        } else {
          setPrices(
            DEFAULT_PRICE_ITEMS.map((item, idx) => ({
              ...item,
              id: `p-${idx}`,
              shop_id: shop.id,
            }))
          );
        }
      } else {
        // If no shop exists, redirect to register
        router.replace('/shop/register');
      }
      setIsLoading(false);
    }
    loadPrices();
  }, [user, router]);

  const handlePriceChange = (index: number, newPrice: string) => {
    const val = parseFloat(newPrice);
    setPrices((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        price: isNaN(val) ? 0 : val,
      };
      return copy;
    });
    setSavedSuccess(false);
  };

  const handleToggleEnabled = (index: number) => {
    setPrices((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        is_enabled: !copy[index].is_enabled,
      };
      return copy;
    });
    setSavedSuccess(false);
  };

  const handleSave = async () => {
    if (!shopId) return;
    setIsSaving(true);
    setErrorMessage(null);

    try {
      await ShopsService.saveShopPrices(shopId, prices);
      setSavedSuccess(true);

      // Request notification permissions after completing shop onboarding prices
      try {
        await requestAndRegisterNotifications(user?.id || 'demo-shopkeeper-uuid', 'shopkeeper');
      } catch (notifErr) {
        console.debug('Notification request skipped:', notifErr);
      }

      setTimeout(() => setSavedSuccess(false), 4000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save prices.');
    } finally {
      setIsSaving(false);
    }
  };

  // Group prices by category
  const bwItems = prices.filter((p) => p.category === 'bw');
  const colorItems = prices.filter((p) => p.category === 'color');
  const extraItems = prices.filter((p) => p.category === 'extra');

  return (
    <MobileShell
      headerTitle="Manage Xerox Rates"
      showBack
      onBack={() => router.push('/shop')}
    >
      <div className="flex-1 p-5 pb-8 space-y-5">
        {/* Header intro */}
        <div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white">
            Set Your Print Rates (₹)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Simple and transparent pricing helps customers place orders faster without haggling.
          </p>
        </div>

        {savedSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Xerox rates updated successfully! Customers see new rates now.</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Section 1: Black & White Printing */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-white" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
              Black & White (B&W) Xerox
            </h3>
          </div>

          <div className="space-y-2.5">
            {prices.map((item, idx) => {
              if (item.category !== 'bw') return null;
              return (
                <div
                  key={item.item_key}
                  className={`p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 ${
                    item.is_enabled
                      ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                      : 'border-slate-100 dark:border-slate-800/60 bg-slate-50 dark:bg-slate-900/40 opacity-60'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white text-sm">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Units: {item.unit}
                    </div>
                  </div>

                  {/* Price input */}
                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 focus-within:border-blue-600">
                      <span className="text-xs font-bold text-slate-500">₹</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={item.price}
                        disabled={!item.is_enabled}
                        onChange={(e) => handlePriceChange(idx, e.target.value)}
                        className="w-14 text-right font-black text-slate-900 dark:text-white text-base bg-transparent outline-none disabled:opacity-50"
                      />
                    </div>

                    {/* Toggle button */}
                    <button
                      type="button"
                      onClick={() => handleToggleEnabled(idx)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        item.is_enabled
                          ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {item.is_enabled ? 'Active' : 'Off'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 2: Color Printing */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
              Color Printing
            </h3>
          </div>

          <div className="space-y-2.5">
            {prices.map((item, idx) => {
              if (item.category !== 'color') return null;
              return (
                <div
                  key={item.item_key}
                  className={`p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 ${
                    item.is_enabled
                      ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                      : 'border-slate-100 dark:border-slate-800/60 bg-slate-50 dark:bg-slate-900/40 opacity-60'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white text-sm">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Units: {item.unit}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 focus-within:border-blue-600">
                      <span className="text-xs font-bold text-slate-500">₹</span>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={item.price}
                        disabled={!item.is_enabled}
                        onChange={(e) => handlePriceChange(idx, e.target.value)}
                        className="w-14 text-right font-black text-slate-900 dark:text-white text-base bg-transparent outline-none disabled:opacity-50"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleEnabled(idx)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        item.is_enabled
                          ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {item.is_enabled ? 'Active' : 'Off'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 3: Extra Services (Binding, Lamination, Photos) */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
              Finishing & Extra Services
            </h3>
          </div>

          <div className="space-y-2.5">
            {prices.map((item, idx) => {
              if (item.category !== 'extra') return null;
              return (
                <div
                  key={item.item_key}
                  className={`p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 ${
                    item.is_enabled
                      ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                      : 'border-slate-100 dark:border-slate-800/60 bg-slate-50 dark:bg-slate-900/40 opacity-60'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white text-sm">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Units: {item.unit}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 focus-within:border-blue-600">
                      <span className="text-xs font-bold text-slate-500">₹</span>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={item.price}
                        disabled={!item.is_enabled}
                        onChange={(e) => handlePriceChange(idx, e.target.value)}
                        className="w-14 text-right font-black text-slate-900 dark:text-white text-base bg-transparent outline-none disabled:opacity-50"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleEnabled(idx)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        item.is_enabled
                          ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {item.is_enabled ? 'Active' : 'Off'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Save CTA */}
        <div className="pt-4 space-y-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-base shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Saving Xerox Rates...</span>
              </>
            ) : (
              <>
                <Save className="w-5 h-5" />
                <span>Save All Rates</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => router.push('/shop')}
            className="w-full py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs"
          >
            Back to Shop Dashboard
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
