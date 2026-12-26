'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { ShopsService } from '@/lib/shopsService';
import { Shop } from '@/lib/types';
import {
  LogOut,
  Store,
  Printer,
  IndianRupee,
  ChevronRight,
  Power,
  BellRing,
  Pencil,
  Tag,
  CheckCircle2,
  Clock,
  MapPin,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Monitor,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { useShopRealtimeOrders } from '@/lib/useRealtime';
import { requestAndRegisterNotifications, isNotificationPermissionGranted } from '@/lib/notifications';

export default function ShopOwnerHomePage() {
  const router = useRouter();
  const { user, profile, logout } = useAuth();

  const [shop, setShop] = useState<Shop | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpenForOrders, setIsOpenForOrders] = useState(true);
  const [isToggling, setIsToggling] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [hasNotifPermission, setHasNotifPermission] = useState(false);
  const [isRequestingNotif, setIsRequestingNotif] = useState(false);

  const fetchShopOrders = React.useCallback(async (shopId: string) => {
    try {
      const res = await fetch(`/api/shops/orders?shopId=${shopId}`);
      const data = await res.json();
      if (res.ok && data.orders) {
        setOrders(data.orders);
      }
    } catch (err) {
      console.warn('Failed to fetch orders:', err);
    }
  }, []);

  useEffect(() => {
    async function initShop() {
      if (!user) return;
      const ownerShop = await ShopsService.getOwnerShop(user.id);

      if (!ownerShop) {
        // Shop owner has no shop registered -> route to register flow
        router.replace('/shop/register');
        return;
      }

      setShop(ownerShop);
      setIsOpenForOrders(ownerShop.is_open);
      setHasNotifPermission(isNotificationPermissionGranted());
      setIsLoading(false);
      fetchShopOrders(ownerShop.id);
    }

    initShop();

    // Listen for live updates
    const handleUpdate = () => {
      if (user) {
        ShopsService.getOwnerShop(user.id).then((s) => {
          if (s) {
            setShop(s);
            setIsOpenForOrders(s.is_open);
            fetchShopOrders(s.id);
          }
        });
      }
    };

    window.addEventListener('eazyprint_shops_updated', handleUpdate);
    return () => window.removeEventListener('eazyprint_shops_updated', handleUpdate);
  }, [user, router, fetchShopOrders]);

  // Phase 5: Realtime order updates on home screen
  useShopRealtimeOrders(shop?.id, () => {
    if (shop?.id) fetchShopOrders(shop.id);
  });

  const handleToggleOpen = async () => {
    if (!shop || isToggling) return;
    const nextState = !isOpenForOrders;
    setIsToggling(true);
    setIsOpenForOrders(nextState);

    try {
      await ShopsService.toggleShopOpen(shop.id, nextState);
    } catch (e) {
      console.error('Failed to toggle open state:', e);
      setIsOpenForOrders(!nextState);
    } finally {
      setIsToggling(false);
    }
  };

  const handleToggleStatusBadge = async () => {
    if (!shop) return;
    const nextStatus = shop.status === 'approved' ? 'pending' : 'approved';
    const updated = await ShopsService.saveShop({
      ...shop,
      status: nextStatus,
    });
    setShop(updated);
  };

  const handleLogout = async () => {
    if (confirm('Are you sure you want to log out of your Shop Owner account?')) {
      await logout();
    }
  };

  if (isLoading) {
    return (
      <MobileShell hideHeader>
        <div className="flex-1 flex items-center justify-center p-8 text-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Loading Shop Console...
            </p>
          </div>
        </div>
      </MobileShell>
    );
  }

  const primaryPhoto =
    shop?.photos?.[0] ||
    'https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=600&q=80';

  return (
    <MobileShell hideHeader>
      <div className="flex-1 flex flex-col justify-between p-5 bg-slate-50 dark:bg-slate-900 pb-8">
        <div className="space-y-4">
          {/* Top Shop Profile Card */}
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-amber-500 bg-slate-100 dark:bg-slate-700 shrink-0">
                <img src={primaryPhoto} alt={shop?.name} className="w-full h-full object-cover" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                    Shop Owner
                  </span>
                  {/* Status Badge */}
                  <button
                    onClick={handleToggleStatusBadge}
                    title="Click to toggle status for testing approval flow"
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      shop?.status === 'approved'
                        ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {shop?.status === 'approved' ? (
                      <>
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        <span>Approved</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3 text-amber-600" />
                        <span>Pending Approval</span>
                      </>
                    )}
                  </button>
                </div>

                <h2 className="text-base font-bold text-slate-900 dark:text-white mt-1 truncate">
                  {shop?.name || 'My Print Shop'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{shop?.address}</span>
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              title="Logout"
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 transition shrink-0 ml-2"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* Big Open/Closed Master Switch (Requirement 3) */}
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-800 border-2 border-slate-200/90 dark:border-slate-700 shadow-md">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Store Live Status
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span
                    className={`w-3.5 h-3.5 rounded-full ${
                      isOpenForOrders ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                    }`}
                  />
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {isOpenForOrders ? 'STORE IS OPEN' : 'STORE IS CLOSED'}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {isOpenForOrders
                    ? 'Customers nearby can find you and send print jobs.'
                    : 'Shop is marked closed. No incoming jobs accepted.'}
                </p>
              </div>

              {/* Big Interactive Switch Button */}
              <button
                onClick={handleToggleOpen}
                disabled={isToggling}
                className={`py-3.5 px-5 rounded-2xl font-black text-sm transition-all shadow-md active:scale-95 flex items-center gap-2 cursor-pointer ${
                  isOpenForOrders
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30 ring-4 ring-emerald-500/10'
                    : 'bg-slate-700 hover:bg-slate-600 text-white shadow-slate-700/30'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>{isOpenForOrders ? 'OPEN' : 'CLOSED'}</span>
              </button>
            </div>
          </div>

          {/* KYC Payout Status Banner (Razorpay Route Requirement) */}
          <Link
            href="/shop/payouts"
            className={`p-3.5 rounded-2xl border flex items-center justify-between transition group ${
              shop?.kyc_status === 'activated'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-900 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 text-amber-900 dark:text-amber-300'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {shop?.kyc_status === 'activated' ? (
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              )}
              <div>
                <span className="text-xs font-bold block">
                  {shop?.kyc_status === 'activated' ? 'Payout KYC Active' : 'Action Needed: Setup Payout Account'}
                </span>
                <span className="text-[10px] opacity-80">
                  {shop?.kyc_status === 'activated' ? 'Razorpay Route linked account ready' : 'Add PAN & bank details to receive payments'}
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 opacity-50 group-hover:translate-x-0.5 transition" />
          </Link>

          {/* FCM Push Notification & Loud Order Alerts Card */}
          <div className="p-3.5 rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                <BellRing className={`w-4 h-4 ${hasNotifPermission ? '' : 'animate-bounce'}`} />
              </div>
              <div>
                <span className="text-xs font-bold block text-slate-900 dark:text-white">
                  {hasNotifPermission ? 'Loud Order & Push Alerts Active' : 'Order Push Notifications'}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {hasNotifPermission
                    ? 'Channel: eazyprint_orders_channel (High priority with alarm)'
                    : 'Get instant push alerts and repeating siren on new orders'}
                </span>
              </div>
            </div>
            {!hasNotifPermission && (
              <button
                type="button"
                disabled={isRequestingNotif}
                onClick={async () => {
                  setIsRequestingNotif(true);
                  const res = await requestAndRegisterNotifications(user?.id || 'demo-shopkeeper-uuid', 'shopkeeper');
                  if (res.granted) setHasNotifPermission(true);
                  setIsRequestingNotif(false);
                }}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] shadow-sm transition-all"
              >
                {isRequestingNotif ? 'Enabling...' : 'Enable'}
              </button>
            )}
          </div>

          {/* Quick Action Buttons for Shop Management */}
          <div className="grid grid-cols-3 gap-2">
            <Link
              href="/shop/orders"
              className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/60 hover:border-indigo-400 text-indigo-900 dark:text-indigo-200 flex flex-col justify-between group transition active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <Printer className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <ChevronRight className="w-3.5 h-3.5 text-indigo-400 group-hover:translate-x-0.5 transition" />
              </div>
              <div className="mt-2.5">
                <span className="font-bold text-[11px] block">Print Orders</span>
                <span className="text-[9px] text-indigo-700/80 dark:text-indigo-300">Live queue</span>
              </div>
            </Link>

            <Link
              href="/shop/prices"
              className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 hover:border-blue-400 text-blue-900 dark:text-blue-200 flex flex-col justify-between group transition active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <Tag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <ChevronRight className="w-3.5 h-3.5 text-blue-400 group-hover:translate-x-0.5 transition" />
              </div>
              <div className="mt-2.5">
                <span className="font-bold text-[11px] block">Rates & Xerox</span>
                <span className="text-[9px] text-blue-700/80 dark:text-blue-300">B&W, Color</span>
              </div>
            </Link>

            <Link
              href="/shop/payouts"
              className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-400 text-slate-800 dark:text-slate-200 flex flex-col justify-between group transition active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <IndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition" />
              </div>
              <div className="mt-2.5">
                <span className="font-bold text-[11px] block">Bank Payout</span>
                <span className="text-[9px] text-slate-500">Route KYC</span>
              </div>
            </Link>
          </div>

          {/* Preview as Customer */}
          {shop && (
            <Link
              href={`/customer/shop/${shop.id}`}
              className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-750 transition"
            >
              <div className="flex items-center gap-2">
                <ExternalLink className="w-4 h-4 text-blue-600" />
                <span>Preview how customers see your shop</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>
          )}

          {/* Live Real-time Order Counters */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Orders Queue</span>
              </h4>
              <Link href="/shop/orders" className="text-[11px] text-blue-600 font-bold hover:underline">
                View all ({orders.length})
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Link
                href="/shop/orders"
                className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-center transition hover:border-amber-400"
              >
                <span className="text-[10px] font-bold text-amber-800 uppercase block">New</span>
                <span className="text-xl font-black text-amber-900 dark:text-amber-200">
                  {orders.filter((o) => o.status === 'paid').length}
                </span>
              </Link>

              <Link
                href="/shop/orders"
                className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 text-center transition hover:border-indigo-400"
              >
                <span className="text-[10px] font-bold text-indigo-800 uppercase block">Printing</span>
                <span className="text-xl font-black text-indigo-900 dark:text-indigo-200">
                  {orders.filter((o) => o.status === 'accepted' || o.status === 'printing').length}
                </span>
              </Link>

              <Link
                href="/shop/orders"
                className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-center transition hover:border-emerald-400"
              >
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">Ready</span>
                <span className="text-xl font-black text-emerald-900 dark:text-emerald-200">
                  {orders.filter((o) => o.status === 'ready').length}
                </span>
              </Link>
            </div>
          </div>

          {/* PC Dashboard Card */}
          <Link
            href="/shop/dashboard"
            className="p-3.5 rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 border border-indigo-500/30 text-white flex items-center justify-between shadow-md hover:border-indigo-400 transition group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-blue-300">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>Open PC Print Terminal</span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/40 text-blue-200 font-bold uppercase">
                    Chrome / Windows
                  </span>
                </h5>
                <p className="text-[10px] text-slate-300">
                  1-Click open and print customer documents from computer
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
          </Link>
        </div>

        {/* Logout */}
        <div className="pt-6">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3.5 px-4 rounded-2xl bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-900/60 text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout Shop Account</span>
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
