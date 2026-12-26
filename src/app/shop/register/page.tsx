'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { ShopsService } from '@/lib/shopsService';
import { Shop } from '@/lib/types';
import { InteractiveMapView } from '@/components/map/InteractiveMapView';
import {
  Store,
  Phone,
  MapPin,
  Clock,
  Calendar,
  Image as ImageIcon,
  FileCheck,
  ArrowRight,
  Loader2,
  Navigation,
  Check,
} from 'lucide-react';
import { requestAndRegisterNotifications } from '@/lib/notifications';

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function ShopRegistrationPage() {
  const router = useRouter();
  const { user, profile } = useAuth();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [existingShopId, setExistingShopId] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState(profile?.shop_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('560095');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: 12.9352,
    longitude: 77.6245,
  });
  const [opensAt, setOpensAt] = useState('08:30');
  const [closesAt, setClosesAt] = useState('21:30');
  const [workingDays, setWorkingDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  const [photoUrl, setPhotoUrl] = useState(
    'https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=600&q=80'
  );
  const [gstNumber, setGstNumber] = useState('');
  const [showMapModal, setShowMapModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function loadShop() {
      if (!user) return;
      const shop = await ShopsService.getOwnerShop(user.id);
      if (shop) {
        setExistingShopId(shop.id);
        setName(shop.name);
        setPhone(shop.phone);
        setAddress(shop.address);
        setPincode(shop.pincode);
        setCoords({ latitude: shop.latitude, longitude: shop.longitude });
        setOpensAt(shop.opens_at);
        setClosesAt(shop.closes_at);
        setWorkingDays(shop.working_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
        if (shop.photos?.[0]) setPhotoUrl(shop.photos[0]);
        if (shop.gst_number) setGstNumber(shop.gst_number);
      }
      setIsLoading(false);
    }
    loadShop();
  }, [user]);

  const handleDayToggle = (day: string) => {
    if (workingDays.includes(day)) {
      if (workingDays.length > 1) {
        setWorkingDays(workingDays.filter((d) => d !== day));
      }
    } else {
      setWorkingDays([...workingDays, day]);
    }
  };

  const handleGetCurrentLocation = () => {
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            latitude: parseFloat(pos.coords.latitude.toFixed(4)),
            longitude: parseFloat(pos.coords.longitude.toFixed(4)),
          });
        },
        (err) => {
          setErrorMessage('Could not retrieve GPS location. Please tap on the map to set location.');
        }
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMessage('Please enter your shop name.');
      return;
    }
    if (!address.trim()) {
      setErrorMessage('Please enter your shop full address.');
      return;
    }
    if (!pincode.trim() || pincode.length !== 6) {
      setErrorMessage('Please enter a valid 6-digit Indian PIN code.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const saved = await ShopsService.saveShop({
        id: existingShopId || undefined,
        owner_id: user?.id || 'demo-shopkeeper-uuid',
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        pincode: pincode.trim(),
        latitude: coords.latitude,
        longitude: coords.longitude,
        opens_at: opensAt,
        closes_at: closesAt,
        working_days: workingDays,
        gst_number: gstNumber.trim() || null,
        photos: [photoUrl],
        status: 'approved',
      });

      // Request notification permissions after shop onboarding
      try {
        await requestAndRegisterNotifications(user?.id || 'demo-shopkeeper-uuid', 'shopkeeper');
      } catch (notifErr) {
        console.debug('Notification request skipped:', notifErr);
      }

      // Navigate to price setup
      router.push('/shop/prices');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save shop registration.');
      setIsSaving(false);
    }
  };

  return (
    <MobileShell
      headerTitle={existingShopId ? 'Edit Shop Details' : 'Register Print Shop'}
      showBack
      onBack={() => router.push('/shop')}
    >
      <div className="flex-1 p-5 pb-8 space-y-5">
        {/* Header intro */}
        <div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white">
            {existingShopId ? 'Update Store Details' : 'Register Your Print Store'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Fill in store timings, address, and map location so nearby customers can discover you.
          </p>
        </div>

        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Shop Name */}
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Print / Xerox Shop Name <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-blue-600 px-3.5 py-3">
              <Store className="w-5 h-5 text-slate-400 mr-2.5 shrink-0" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sri Balaji Xerox & Digital Color Lab"
                className="w-full text-sm font-semibold bg-transparent outline-none text-slate-900 dark:text-white placeholder:text-slate-400"
                required
              />
            </div>
          </div>

          {/* Contact Phone */}
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Shop Contact Number <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-blue-600 px-3.5 py-3">
              <Phone className="w-5 h-5 text-slate-400 mr-2.5 shrink-0" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full text-sm font-semibold bg-transparent outline-none text-slate-900 dark:text-white placeholder:text-slate-400"
                required
              />
            </div>
          </div>

          {/* Full Address */}
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Full Shop Address <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-start rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-blue-600 px-3.5 py-3">
              <MapPin className="w-5 h-5 text-slate-400 mr-2.5 mt-0.5 shrink-0" />
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
                placeholder="e.g. Shop 4, 5th Cross, 60 Feet Road, 6th Block, Koramangala, Bengaluru"
                className="w-full text-sm font-medium bg-transparent outline-none text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
                required
              />
            </div>
          </div>

          {/* Pincode & Map location */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                PIN Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="560095"
                className="w-full text-sm font-semibold rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-3 outline-none focus:border-blue-600"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                GPS Location
              </label>
              <button
                type="button"
                onClick={() => setShowMapModal(true)}
                className="w-full py-3 px-3 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-blue-100 transition"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Set Map Pin</span>
              </button>
            </div>
          </div>

          {/* Map Preview Widget */}
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 h-32 relative">
            <InteractiveMapView
              userCoords={{ latitude: coords.latitude, longitude: coords.longitude }}
              shops={[]}
              pickerMode
              onLocationPick={(c) => setCoords(c)}
              selectedCoords={coords}
            />
            <button
              type="button"
              onClick={handleGetCurrentLocation}
              className="absolute bottom-2 right-2 z-10 bg-white/95 dark:bg-slate-900/95 text-[11px] font-bold px-2.5 py-1.5 rounded-xl shadow border border-slate-200 flex items-center gap-1"
            >
              <Navigation className="w-3 h-3 text-blue-600" />
              <span>Use Current GPS</span>
            </button>
          </div>

          {/* Working Timings */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Opens At
              </label>
              <div className="flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5">
                <Clock className="w-4 h-4 text-slate-400 mr-2" />
                <input
                  type="time"
                  value={opensAt}
                  onChange={(e) => setOpensAt(e.target.value)}
                  className="w-full text-sm font-semibold bg-transparent outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Closes At
              </label>
              <div className="flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5">
                <Clock className="w-4 h-4 text-slate-400 mr-2" />
                <input
                  type="time"
                  value={closesAt}
                  onChange={(e) => setClosesAt(e.target.value)}
                  className="w-full text-sm font-semibold bg-transparent outline-none"
                />
              </div>
            </div>
          </div>

          {/* Working Days Checkboxes */}
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Working Days
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DAYS_OF_WEEK.map((day) => {
                const isActive = workingDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleDayToggle(day)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photo URL */}
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Store Front Photo
            </label>
            <div className="flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-3">
              <ImageIcon className="w-5 h-5 text-slate-400 mr-2.5 shrink-0" />
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
                className="w-full text-xs font-medium bg-transparent outline-none text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* GST Number (Optional) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                GSTIN Number
              </label>
              <span className="text-[11px] text-slate-400">Optional</span>
            </div>
            <div className="flex items-center rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-3">
              <FileCheck className="w-5 h-5 text-slate-400 mr-2.5 shrink-0" />
              <input
                type="text"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                placeholder="e.g. 29ABCDE1234F1Z5"
                maxLength={15}
                className="w-full text-sm font-semibold tracking-wider bg-transparent outline-none text-slate-900 dark:text-white placeholder:font-normal placeholder:tracking-normal"
              />
            </div>
          </div>

          {/* Submit */}
          <div className="pt-4">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-base shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Saving Shop...</span>
                </>
              ) : (
                <>
                  <span>{existingShopId ? 'Save & Proceed to Rates' : 'Register & Set Prices'}</span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Fullscreen Map Pin Picker Modal */}
      {showMapModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 flex flex-col p-4 animate-fade-in">
          <div className="flex-1 rounded-3xl overflow-hidden relative shadow-2xl bg-white dark:bg-slate-900 flex flex-col">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 z-10">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Drag Pin or Tap to Set Shop Coordinates
              </h3>
              <button
                onClick={() => setShowMapModal(false)}
                className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold text-xs"
              >
                Done
              </button>
            </div>
            <div className="flex-1">
              <InteractiveMapView
                userCoords={{ latitude: coords.latitude, longitude: coords.longitude }}
                shops={[]}
                pickerMode
                onLocationPick={(c) => setCoords(c)}
                selectedCoords={coords}
              />
            </div>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
