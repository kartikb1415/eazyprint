'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { ShopsService } from '@/lib/shopsService';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { Shop, UserCoordinates } from '@/lib/types';
import {
  MapPin,
  Clock,
  Phone,
  Navigation,
  Star,
  Printer,
  ChevronLeft,
  Calendar,
  CheckCircle2,
  FileText,
  Lock,
  Share2,
} from 'lucide-react';

function ShopDetailContent() {
  const params = useParams();
  const router = useRouter();
  const shopId = (params?.id as string) || '';

  const [shop, setShop] = useState<Shop | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [userCoords, setUserCoords] = useState<UserCoordinates>(() => ShopsService.getCachedLocation());
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const [reviewsList, setReviewsList] = useState<any[]>([]);
  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    setNow(Date.now());
    async function loadShop() {
      if (!shopId) return;
      const data = await ShopsService.getShopById(shopId, userCoords);
      setShop(data);
      setIsLoading(false);

      // Fetch reviews
      try {
        const revRes = await fetch(`/api/reviews?shopId=${encodeURIComponent(shopId)}`);
        const revData = await revRes.json();
        if (revRes.ok && revData.reviews) {
          setReviewsList(revData.reviews);
          if (data) {
            data.avg_rating = revData.avg_rating;
            data.rating_count = revData.count;
          }
        }
      } catch (err) {
        console.warn('Failed to load reviews:', err);
      }
    }
    loadShop();

    // Supabase Realtime subscription for live Open/Closed & presence status
    let channel: any = null;
    if (isSupabaseConfigured && supabase && shopId) {
      try {
        const channelName = `cust-shop-${shopId}-${Math.random().toString(36).slice(2, 7)}`;
        channel = supabase
          .channel(channelName)
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'shops',
              filter: `id=eq.${shopId}`,
            },
            (payload: any) => {
              if (payload.new) {
                setShop((prev) => (prev ? { ...prev, ...payload.new } : payload.new));
              }
            }
          )
          .subscribe();
      } catch (err) {
        console.warn('Realtime subscription error in shop detail:', err);
      }
    }

    return () => {
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [shopId, userCoords]);

  if (isLoading) {
    return (
      <MobileShell hideHeader>
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-bold text-slate-500 uppercase">Loading Shop Details...</p>
          </div>
        </div>
      </MobileShell>
    );
  }

  if (!shop) {
    return (
      <MobileShell headerTitle="Shop Not Found" showBack onBack={() => router.push('/customer')}>
        <div className="flex-1 p-8 text-center space-y-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Shop Not Found</h3>
          <p className="text-xs text-slate-500">The requested Xerox store is currently unavailable.</p>
          <button
            onClick={() => router.push('/customer')}
            className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold"
          >
            Back to Nearby Shops
          </button>
        </div>
      </MobileShell>
    );
  }

  const photos =
    shop.photos && shop.photos.length > 0
      ? shop.photos
      : ['https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=600&q=80'];

  const handleGetDirections = () => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${shop.latitude},${shop.longitude}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCallShop = () => {
    window.location.href = `tel:${shop.phone}`;
  };

  // Group prices by category
  const prices = shop.prices || [];
  const bwPrices = prices.filter((p) => p.category === 'bw' && p.is_enabled);
  const colorPrices = prices.filter((p) => p.category === 'color' && p.is_enabled);
  const extraPrices = prices.filter((p) => p.category === 'extra' && p.is_enabled);

  const fallbackShopPhoto = 'https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=800&q=80';
  const activePhoto = (photos && photos[activePhotoIdx] && photos[activePhotoIdx].trim()) || (photos && photos[0] && photos[0].trim()) || fallbackShopPhoto;

  return (
    <MobileShell hideHeader>
      <div className="flex-1 flex flex-col bg-slate-50 dark:bg-slate-900 pb-20 relative overflow-y-auto">
        {/* Photo Gallery with overlay header */}
        <div className="relative w-full h-64 sm:h-72 bg-slate-200 dark:bg-slate-800 shrink-0">
          <img
            src={activePhoto}
            alt={shop.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/40" />

          {/* Top navigation actions */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
            <button
              onClick={() => router.push('/customer')}
              className="w-10 h-10 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur text-slate-800 dark:text-white flex items-center justify-center shadow-lg active:scale-95 transition cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              onClick={() => {
                if (navigator.share) {
                  navigator.share({ title: shop.name, text: `Check out ${shop.name} on EazyPrint!`, url: window.location.href });
                } else {
                  navigator.clipboard.writeText(window.location.href);
                  alert('Shop link copied to clipboard!');
                }
              }}
              className="w-10 h-10 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur text-slate-800 dark:text-white flex items-center justify-center shadow-lg active:scale-95 transition cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>

          {/* Bottom photo dots */}
          {photos.length > 1 && (
            <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5 z-10">
              {photos.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setActivePhotoIdx(i)}
                  className={`w-2 h-2 rounded-full transition-all ${
                    i === activePhotoIdx ? 'w-5 bg-white' : 'bg-white/50'
                  }`}
                />
              ))}
            </div>
          )}

          {/* Live Open / Closed Pill */}
          <div className="absolute bottom-4 left-4 z-10">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold shadow-md backdrop-blur-md flex items-center gap-1.5 ${
                shop.is_open ? 'bg-emerald-500 text-white' : 'bg-slate-800/90 text-slate-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${shop.is_open ? 'bg-white animate-pulse' : 'bg-slate-400'}`} />
              {shop.is_open ? 'OPEN FOR PRINTING' : 'CURRENTLY CLOSED'}
            </span>
          </div>
        </div>

        {/* Shop Overview Information Card */}
        <div className="p-5 space-y-4 -mt-4 bg-white dark:bg-slate-900 rounded-t-3xl relative z-10 shadow-lg">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 uppercase tracking-wider">
                Verified Xerox Shop
              </span>

              {/* Realtime Shop Presence */}
              {shop.last_seen_at && now > 0 && new Date(shop.last_seen_at).getTime() > now - 15 * 60 * 1000 ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Active Terminal</span>
                </span>
              ) : null}

              <div className="flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>{shop.avg_rating || shop.rating || '4.5'}</span>
                <span className="text-slate-400 font-normal">
                  ({shop.rating_count || reviewsList.length || 0} reviews)
                </span>
              </div>
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5">
              {shop.name}
            </h1>

            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-start gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>{shop.address} • PIN {shop.pincode}</span>
            </p>
          </div>

          {/* Distance & Action Bar */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={handleGetDirections}
              className="py-3 px-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
            >
              <Navigation className="w-4 h-4" />
              <span>
                Directions ({shop.distance_km !== undefined ? `${shop.distance_km} km` : 'Map'})
              </span>
            </button>

            <button
              onClick={handleCallShop}
              className="py-3 px-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer border border-slate-200 dark:border-slate-700"
            >
              <Phone className="w-4 h-4 text-emerald-600" />
              <span>Call Shop</span>
            </button>
          </div>

          {/* Timings and Working Days */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold">
                <Clock className="w-4 h-4 text-blue-600" />
                <span>Operating Hours:</span>
              </div>
              <span className="font-bold text-slate-900 dark:text-white">
                {shop.opens_at} AM – {shop.closes_at} PM
              </span>
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold">
                <Calendar className="w-4 h-4 text-amber-500" />
                <span>Open Days:</span>
              </div>
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                {shop.working_days?.join(', ') || 'Mon-Sat'}
              </span>
            </div>
          </div>

          {/* Full Price List */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Printer className="w-4 h-4 text-blue-600" />
                <span>Printing & Xerox Rate Card</span>
              </h3>
              <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded-full">
                Live Pricing
              </span>
            </div>

            {/* B&W Prices */}
            {bwPrices.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Black & White (B&W) Prints
                </h4>
                <div className="space-y-1.5">
                  {bwPrices.map((item) => (
                    <div
                      key={item.item_key}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{item.label}</span>
                        <span className="text-[10px] text-slate-400 block">{item.unit}</span>
                      </div>
                      <span className="font-black text-slate-900 dark:text-white text-sm">
                        ₹{item.price.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Color Prices */}
            {colorPrices.length > 0 && (
              <div className="space-y-2 pt-1">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Color Prints
                </h4>
                <div className="space-y-1.5">
                  {colorPrices.map((item) => (
                    <div
                      key={item.item_key}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{item.label}</span>
                        <span className="text-[10px] text-slate-400 block">{item.unit}</span>
                      </div>
                      <span className="font-black text-blue-600 dark:text-blue-400 text-sm">
                        ₹{item.price.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Extra Services */}
            {extraPrices.length > 0 && (
              <div className="space-y-2 pt-1">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Binding & Extra Services
                </h4>
                <div className="space-y-1.5">
                  {extraPrices.map((item) => (
                    <div
                      key={item.item_key}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{item.label}</span>
                        <span className="text-[10px] text-slate-400 block">{item.unit}</span>
                      </div>
                      <span className="font-black text-amber-600 dark:text-amber-400 text-sm">
                        ₹{item.price.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Customer Reviews Section */}
            <div className="space-y-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Customer Reviews ({reviewsList.length})
                </h4>
                <div className="flex items-center gap-1 text-xs font-bold text-amber-500">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  <span>{shop.avg_rating || '4.5'} rating</span>
                </div>
              </div>

              {reviewsList.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 text-center text-xs text-slate-400">
                  No written reviews yet. Be the first to print and leave a review!
                </div>
              ) : (
                <div className="space-y-2">
                  {reviewsList.slice(0, 5).map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {rev.customer_name || 'Student / Customer'}
                        </span>
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3 h-3 ${
                                s <= rev.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      {rev.comment && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          &quot;{rev.comment}&quot;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Fixed Bottom CTA: "Print Here" (Enabled for open shops in Phase 3) */}
        <div className="fixed bottom-0 left-0 right-0 p-3.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 max-w-[430px] mx-auto z-30">
          <div className="flex flex-col gap-1.5">
            {shop.is_open ? (
              <button
                onClick={() => router.push(`/customer/order/upload?shopId=${shop.id}`)}
                className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25 transition-all"
              >
                <Printer className="w-4 h-4" />
                <span>Print Here</span>
              </button>
            ) : (
              <button
                disabled
                className="w-full py-4 px-6 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed shadow-inner"
              >
                <Lock className="w-4 h-4" />
                <span>Shop Currently Closed</span>
              </button>
            )}
            <p className="text-[10px] text-center text-slate-400 font-medium">
              {shop.is_open ? '✨ Pick files, select color/sides & view live price' : '⚠️ This store is not accepting print orders right now'}
            </p>
          </div>
        </div>
      </div>
    </MobileShell>
  );
}

export default function ShopDetailPage() {
  return (
    <Suspense
      fallback={
        <MobileShell hideHeader>
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
          </div>
        </MobileShell>
      }
    >
      <ShopDetailContent />
    </Suspense>
  );
}
