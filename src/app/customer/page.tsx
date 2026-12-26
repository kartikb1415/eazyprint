'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { ShopsService } from '@/lib/shopsService';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { Shop, UserCoordinates, ShopSortOption } from '@/lib/types';
import { ShopCard } from '@/components/customer/ShopCard';
import { InteractiveMapView } from '@/components/map/InteractiveMapView';
import { LocationPermissionModal } from '@/components/customer/LocationPermissionModal';
import {
  MapPin,
  List,
  Map as MapIcon,
  Search,
  Filter,
  RefreshCw,
  LogOut,
  SlidersHorizontal,
  Sparkles,
  ChevronDown,
  Navigation,
  Compass,
  ShoppingBag,
  Store,
} from 'lucide-react';

export default function CustomerHomePage() {
  const router = useRouter();
  const { user, profile, logout } = useAuth();

  // Location state
  const [userCoords, setUserCoords] = useState<UserCoordinates>(() => ShopsService.getCachedLocation());
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // View state: 'list' or 'map'
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  // Filter & search states
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [searchQuery, setSearchQuery] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [sortBy, setSortBy] = useState<ShopSortOption>('nearest');

  // Shops data
  const [shops, setShops] = useState<Shop[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Check if first-time location request needed
  useEffect(() => {
    const cached = localStorage.getItem('eazyprint_location_asked');
    if (!cached) {
      setShowLocationModal(true);
      localStorage.setItem('eazyprint_location_asked', 'true');
    }
  }, []);

  // Fetch shops
  const fetchShops = async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    try {
      const data = await ShopsService.getNearbyShops(userCoords, radiusKm, {
        openOnly,
        search: searchQuery,
      });
      setShops(data);
    } catch (e) {
      console.error('Failed to load shops:', e);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchShops();

    // 1. In-browser custom event listener
    const handleUpdate = () => {
      fetchShops(false);
    };
    window.addEventListener('eazyprint_shops_updated', handleUpdate);

    // 2. Supabase Realtime subscription for live shop status changes
    let channel: any = null;
    if (isSupabaseConfigured && supabase) {
      try {
        const channelName = `pub-shops-${Math.random().toString(36).slice(2, 7)}`;
        channel = supabase
          .channel(channelName)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'shops',
            },
            () => {
              fetchShops(false);
            }
          )
          .subscribe();
      } catch (err) {
        console.warn('Realtime subscription error in customer page:', err);
      }
    }

    return () => {
      window.removeEventListener('eazyprint_shops_updated', handleUpdate);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [userCoords, radiusKm, openOnly, searchQuery]);

  // Handle GPS location request
  const handleRequestGPS = () => {
    setIsLocating(true);
    setLocationError(null);

    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords: UserCoordinates = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            source: 'gps',
            areaName: 'Current Location (GPS)',
          };
          setUserCoords(coords);
          ShopsService.saveCachedLocation(coords);
          setIsLocating(false);
          setShowLocationModal(false);
        },
        (error) => {
          setIsLocating(false);
          setLocationError('Location access was denied or timed out. Please select an area manually below.');
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setIsLocating(false);
      setLocationError('Geolocation is not supported by your browser. Please select an area manually.');
    }
  };

  const handleSelectPresetArea = (coords: UserCoordinates) => {
    setUserCoords(coords);
    ShopsService.saveCachedLocation(coords);
    setShowLocationModal(false);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchShops(false);
  };

  // Sorted shops
  const sortedShops = useMemo(() => {
    const list = [...shops];
    if (sortBy === 'nearest') {
      list.sort((a, b) => (a.distance_km || 0) - (b.distance_km || 0));
    } else if (sortBy === 'cheapest') {
      list.sort((a, b) => (a.starting_price || 0) - (b.starting_price || 0));
    } else if (sortBy === 'rating') {
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    }
    return list;
  }, [shops, sortBy]);

  return (
    <MobileShell hideHeader>
      <div className="flex-1 flex flex-col bg-slate-50 dark:bg-slate-900 overflow-hidden">
        {/* Top Header & Location Bar */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 p-4 space-y-3 z-10 shadow-sm">
          {/* Location Picker Header */}
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setShowLocationModal(true)}
              className="flex items-center gap-2 text-left group"
            >
              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Your Location
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1 group-hover:text-blue-600 transition truncate max-w-[190px]">
                  <span>{userCoords.areaName || 'Koramangala, Bengaluru'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </span>
              </div>
            </button>

            {/* List vs Map Switcher */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
              <button
                onClick={() => setViewMode('list')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>

              <button
                onClick={() => setViewMode('map')}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  viewMode === 'map'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Map</span>
              </button>
            </div>
          </div>

          {/* Search Input Bar */}
          <div className="relative flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 focus-within:border-blue-600 px-3 py-2.5 transition">
            <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Xerox shop name or area..."
              className="w-full text-xs font-medium bg-transparent outline-none text-slate-900 dark:text-white placeholder:text-slate-400"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-xs text-slate-400 hover:text-slate-600">
                ✕
              </button>
            )}
          </div>

          {/* Filters Bar: Radius & Toggles */}
          <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar pt-1 text-xs">
            {/* Radius Pills */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Radius:</span>
              {[2, 5, 10].map((r) => (
                <button
                  key={r}
                  onClick={() => setRadiusKm(r)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold transition ${
                    radiusKm === r
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {r} km
                </button>
              ))}
            </div>

            {/* Open Now Pill */}
            <button
              onClick={() => setOpenOnly(!openOnly)}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 transition shrink-0 ${
                openOnly
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${openOnly ? 'bg-white' : 'bg-emerald-500'}`} />
              <span>Open Now</span>
            </button>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ShopSortOption)}
              className="px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 outline-none shrink-0"
            >
              <option value="nearest">Nearest</option>
              <option value="cheapest">Cheapest</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>

        {/* Content Body: Map or List */}
        <div className="flex-1 overflow-y-auto relative">
          {viewMode === 'map' ? (
            <InteractiveMapView
              userCoords={userCoords}
              shops={sortedShops}
              onSelectShop={(shop) => router.push(`/customer/shop/${shop.id}`)}
            />
          ) : (
            <div className="p-4 space-y-3">
              {/* Header result count & refresh */}
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                <span>
                  Showing <strong className="text-slate-900 dark:text-white">{sortedShops.length}</strong> Xerox shops within {radiusKm}km
                </span>

                <button
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold hover:underline"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {/* Skeleton Loaders */}
              {isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="p-3.5 rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 animate-pulse flex gap-3"
                    >
                      <div className="w-24 h-24 rounded-2xl bg-slate-200 dark:bg-slate-700 shrink-0" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-3/4" />
                        <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-1/2" />
                        <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded w-1/3 mt-3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : sortedShops.length === 0 ? (
                /* Empty State (Requirement 8) */
                <div className="p-8 my-6 text-center rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="w-14 h-14 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-600 mx-auto flex items-center justify-center">
                    <Compass className="w-7 h-7" />
                  </div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    No Xerox Shops Nearby Yet
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    Try expanding your search radius to 10 km, turning off the &quot;Open Now&quot; filter, or changing your area location.
                  </p>
                  <button
                    onClick={() => {
                      setRadiusKm(10);
                      setOpenOnly(false);
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold text-xs shadow-md shadow-blue-600/20"
                  >
                    Expand Radius to 10 km
                  </button>
                </div>
              ) : (
                /* Shop Cards List */
                <div className="space-y-3">
                  {sortedShops.map((shop) => (
                    <ShopCard key={shop.id} shop={shop} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Customer Bottom Navigation Bar */}
        <div className="fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 p-2 max-w-[430px] mx-auto z-20 flex items-center justify-around">
          <button
            onClick={() => setViewMode('list')}
            className="flex flex-col items-center gap-1 py-1 px-4 text-blue-600 dark:text-blue-400"
          >
            <Store className="w-5 h-5" />
            <span className="text-[10px] font-bold">Nearby Shops</span>
          </button>

          <button
            onClick={() => router.push('/customer/orders')}
            className="flex flex-col items-center gap-1 py-1 px-4 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300 transition"
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="text-[10px] font-bold">My Orders</span>
          </button>

          <button
            onClick={logout}
            className="flex flex-col items-center gap-1 py-1 px-4 text-slate-400 hover:text-rose-600 transition"
          >
            <LogOut className="w-5 h-5" />
            <span className="text-[10px] font-bold">Logout</span>
          </button>
        </div>

        {/* Location Permission Modal */}
        <LocationPermissionModal
          isOpen={showLocationModal}
          onClose={() => setShowLocationModal(false)}
          onAllowLocation={handleRequestGPS}
          onSelectPreset={handleSelectPresetArea}
          isLoading={isLocating}
          error={locationError}
        />
      </div>
    </MobileShell>
  );
}
