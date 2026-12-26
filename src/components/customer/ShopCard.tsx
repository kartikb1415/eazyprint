'use client';

import React from 'react';
import Link from 'next/link';
import { Shop } from '@/lib/types';
import { MapPin, Star, Clock, ChevronRight, CheckCircle2 } from 'lucide-react';

interface ShopCardProps {
  shop: Shop;
}

export function ShopCard({ shop }: ShopCardProps) {
  const [isActive, setIsActive] = React.useState(false);

  React.useEffect(() => {
    if (shop.last_seen_at) {
      setIsActive(new Date(shop.last_seen_at).getTime() > Date.now() - 15 * 60 * 1000);
    }
  }, [shop.last_seen_at]);

  const fallbackPhoto = 'https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=600&q=80';
  const foundPhoto = Array.isArray(shop.photos) ? shop.photos.find((p) => typeof p === 'string' && p.trim().length > 0) : null;
  const primaryPhoto = (foundPhoto && foundPhoto.trim()) || fallbackPhoto;

  const distanceText =
    shop.distance_km !== undefined
      ? shop.distance_km < 1
        ? `${Math.round(shop.distance_km * 1000)}m away`
        : `${shop.distance_km.toFixed(1)} km away`
      : 'Nearby';

  return (
    <Link
      href={`/customer/shop/${shop.id}`}
      className="block p-3.5 rounded-3xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 shadow-sm hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 transition-all active:scale-[0.99] group"
    >
      <div className="flex gap-3.5">
        {/* Thumbnail photo */}
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-700 shrink-0">
          <img
            src={primaryPhoto}
            alt={shop.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          {/* Open / Closed pill */}
          <div className="absolute top-2 left-2">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold shadow-sm backdrop-blur-md flex items-center gap-1 ${
                shop.is_open
                  ? 'bg-emerald-500/90 text-white'
                  : 'bg-slate-800/80 text-slate-300'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${shop.is_open ? 'bg-white animate-pulse' : 'bg-slate-400'}`} />
              {shop.is_open ? 'OPEN' : 'CLOSED'}
            </span>
          </div>
        </div>

        {/* Info */}
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-start justify-between gap-1">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base leading-snug line-clamp-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                {shop.name}
              </h3>
            </div>

            {/* Address */}
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
              {shop.address}
            </p>

            {/* Rating, Presence and Distance */}
            <div className="flex items-center gap-2 mt-1 text-xs flex-wrap">
              <div className="flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded-md">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                <span>{(shop.avg_rating || shop.rating || 4.5).toFixed(1)}</span>
                {shop.rating_count ? (
                  <span className="text-[10px] text-slate-400 font-normal">({shop.rating_count})</span>
                ) : null}
              </div>

              {/* Presence Active indicator */}
              {isActive ? (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Active</span>
                </span>
              ) : null}

              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-0.5">
                <MapPin className="w-3 h-3" />
                {distanceText}
              </span>
            </div>
          </div>

          {/* Pricing & CTA */}
          <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-700/60 mt-1">
            <div className="text-xs">
              <span className="text-slate-400">Prints from </span>
              <span className="font-black text-slate-900 dark:text-white text-sm text-emerald-600 dark:text-emerald-400">
                ₹{shop.starting_price?.toFixed(1) || '2.0'}
              </span>
              <span className="text-[10px] text-slate-400">/pg</span>
            </div>

            <div className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
              <span>View</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
