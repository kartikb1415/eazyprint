'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { ShopsService } from '@/lib/shopsService';
import { Order, OrderStatus } from '@/lib/types';
import { useShopRealtimeOrders } from '@/lib/useRealtime';
import { NewOrderAlertModal } from '@/components/shop/NewOrderAlertModal';
import { PickupVerifyModal } from '@/components/shop/PickupVerifyModal';
import {
  Printer,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Phone,
  FileText,
  AlertCircle,
  Download,
  IndianRupee,
  Layers,
  ShoppingBag,
  Loader2,
  KeyRound,
  ShieldCheck,
  Monitor,
  Wifi,
  WifiOff,
  Flame,
} from 'lucide-react';

export default function ShopOrdersPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [shop, setShop] = useState<any | null>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Modals
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);
  const [rejectingOrder, setRejectingOrder] = useState<any | null>(null);
  const [rejectionReason, setRejectionReason] = useState('Out of paper / Toner issue');
  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchOrders = useCallback(async (showLoading = false) => {
    if (showLoading) setIsLoading(true);
    try {
      const ownerShop = await ShopsService.getOwnerShop(user?.id || 'demo-shopkeeper-uuid');
      if (!ownerShop) {
        router.replace('/shop');
        return;
      }
      setShop(ownerShop);

      const res = await fetch(`/api/shops/orders?shopId=${ownerShop.id}`);
      const data = await res.json();
      if (res.ok && data.orders) {
        setOrders(data.orders);
      }
    } catch (err) {
      console.error('Failed to load shop orders:', err);
    } finally {
      setIsLoading(false);
    }
  }, [user, router]);

  useEffect(() => {
    fetchOrders(true);
  }, [fetchOrders]);

  // Phase 5 Realtime Subscription & Loud Alarm
  const { status: realtimeStatus, newOrderAlert, dismissNewOrderAlert } = useShopRealtimeOrders(
    shop?.id,
    fetchOrders
  );

  const handleStatusTransition = async (
    orderId: string,
    newStatus: OrderStatus,
    extra?: { reason?: string; estimatedMinutes?: number }
  ) => {
    setUpdatingOrderId(orderId);
    try {
      const res = await fetch('/api/shops/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          shopId: shop?.id,
          newStatus,
          rejectionReason: extra?.reason,
          estimatedMinutes: extra?.estimatedMinutes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update order status.');

      fetchOrders(false);
      setRejectingOrder(null);
    } catch (err: any) {
      alert(err.message || 'Error updating status');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const getStatusPill = (status: OrderStatus) => {
    switch (status) {
      case 'paid':
        return { label: 'New Paid Order', bg: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300' };
      case 'accepted':
        return { label: 'Accepted', bg: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200' };
      case 'printing':
        return { label: 'Printing', bg: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200' };
      case 'ready':
        return { label: 'Ready for Pickup', bg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200' };
      case 'completed':
        return { label: 'Completed & Released', bg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200' };
      case 'rejected':
        return { label: 'Rejected (Refunded)', bg: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200' };
      case 'cancelled':
        return { label: 'Cancelled', bg: 'bg-slate-100 text-slate-500 border-slate-200' };
      default:
        return { label: status, bg: 'bg-slate-100 text-slate-600 border-slate-200' };
    }
  };

  return (
    <MobileShell headerTitle="Shop Print Orders" showBack onBack={() => router.push('/shop')}>
      {/* Real-time Loud Alert Modal */}
      {newOrderAlert && (
        <NewOrderAlertModal
          order={newOrderAlert}
          onAccept={(orderId, mins) => handleStatusTransition(orderId, 'accepted', { estimatedMinutes: mins })}
          onReject={(orderId, reason) => handleStatusTransition(orderId, 'rejected', { reason })}
          onDismiss={dismissNewOrderAlert}
        />
      )}

      {/* Pickup Verification Modal */}
      {verifyingOrderId && (
        <PickupVerifyModal
          orderId={verifyingOrderId}
          shopId={shop?.id}
          isOpen={Boolean(verifyingOrderId)}
          onClose={() => setVerifyingOrderId(null)}
          onSuccess={() => {
            fetchOrders(false);
            setVerifyingOrderId(null);
          }}
        />
      )}

      {/* Rejection Reason Modal */}
      {rejectingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5 space-y-4 border border-rose-200 shadow-2xl">
            <h4 className="text-sm font-black text-rose-700 dark:text-rose-400">
              Reject Order #{rejectingOrder.id}?
            </h4>
            <p className="text-xs text-slate-500">
              This order will be cancelled and the customer will be automatically refunded full ₹{Number(rejectingOrder.total).toFixed(2)}.
            </p>
            <select
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="Out of paper / Toner issue">Out of paper / Toner issue</option>
              <option value="Shop currently overwhelmed with rush">Shop currently overwhelmed with rush</option>
              <option value="Unsupported document size / binding unavailable">Unsupported document size / binding</option>
              <option value="Closing early for emergency">Closing early for emergency</option>
            </select>
            <div className="flex gap-2">
              <button
                onClick={() => setRejectingOrder(null)}
                className="flex-1 py-2 rounded-xl bg-slate-100 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleStatusTransition(rejectingOrder.id, 'rejected', { reason: rejectionReason })}
                className="flex-[2] py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col bg-slate-50 dark:bg-slate-900 pb-20 overflow-y-auto">
        {/* Real-time Status Connection Bar */}
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between text-xs border-b border-slate-800">
          <div className="flex items-center gap-2">
            {realtimeStatus === 'connected' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold text-emerald-400 text-[11px]">Live Updates Active</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                <span className="font-bold text-amber-300 text-[11px]">Reconnecting (Auto-poll)</span>
              </>
            )}
          </div>

          <button
            onClick={() => router.push('/shop/dashboard')}
            className="px-2.5 py-1 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 text-[11px] font-bold flex items-center gap-1 border border-blue-500/30"
          >
            <Monitor className="w-3 h-3" />
            <span>PC Dashboard</span>
          </button>
        </div>

        {/* Live Counters */}
        <div className="p-4 pb-2 grid grid-cols-3 gap-2">
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 text-center">
            <span className="text-[10px] font-bold text-amber-800 uppercase block">New</span>
            <span className="text-xl font-black text-amber-900 dark:text-amber-200">
              {orders.filter((o) => o.status === 'paid').length}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 text-center">
            <span className="text-[10px] font-bold text-indigo-800 uppercase block">Printing</span>
            <span className="text-xl font-black text-indigo-900 dark:text-indigo-200">
              {orders.filter((o) => o.status === 'accepted' || o.status === 'printing').length}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-center">
            <span className="text-[10px] font-bold text-emerald-800 uppercase block">Ready</span>
            <span className="text-xl font-black text-emerald-900 dark:text-emerald-200">
              {orders.filter((o) => o.status === 'ready').length}
            </span>
          </div>
        </div>

        {/* Orders list */}
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center p-12">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          </div>
        ) : orders.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-3xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No Orders Yet</h3>
            <p className="text-xs text-slate-500 max-w-xs">
              When customers place print orders, they appear here live with sound alerts.
            </p>
          </div>
        ) : (
          <div className="p-4 space-y-3.5">
            {orders.map((order) => {
              const pill = getStatusPill(order.status);
              const isUpdating = updatingOrderId === order.id;
              const netPayout = Number(order.total) - Number(order.platform_fee || 0);

              // Auto-reject countdown calculation for new paid orders
              const createdMs = new Date(order.created_at).getTime();
              const currentTimestamp = now || createdMs;
              const autoRejectRemainingSeconds = Math.max(0, Math.floor((createdMs + 10 * 60 * 1000 - currentTimestamp) / 1000));
              const autoRejectMins = Math.floor(autoRejectRemainingSeconds / 60);
              const autoRejectSecs = autoRejectRemainingSeconds % 60;

              return (
                <div
                  key={order.id}
                  className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-sm p-4 space-y-3"
                >
                  {/* Order header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          #{order.id}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${pill.bg}`}>
                          {pill.label}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-1">
                        Customer: {order.customer_name || 'Customer'}
                      </p>
                      {order.customer_phone && (
                        <a
                          href={`tel:${order.customer_phone}`}
                          className="text-[11px] text-blue-600 dark:text-blue-400 flex items-center gap-1 font-semibold"
                        >
                          <Phone className="w-3 h-3" />
                          <span>{order.customer_phone}</span>
                        </a>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="text-sm font-black text-slate-900 dark:text-white block">
                        ₹{Number(order.total).toFixed(2)}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-600">
                        Net: ₹{netPayout.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* 10-Minute Auto-reject Warning Banner for Paid Orders */}
                  {order.status === 'paid' && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-xs flex items-center justify-between text-amber-900 dark:text-amber-200 font-bold">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-600 animate-pulse" />
                        <span>Accept before timeout:</span>
                      </div>
                      <span className="font-mono text-amber-700 dark:text-amber-300 font-black">
                        {autoRejectMins}:{autoRejectSecs < 10 ? '0' : ''}{autoRejectSecs}
                      </span>
                    </div>
                  )}

                  {/* Documents to Print */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Documents to Print ({order.files?.length || 0})
                    </span>

                    {order.files_deleted_at ? (
                      <p className="text-xs text-slate-400 italic">
                        Files deleted for customer privacy.
                      </p>
                    ) : (
                      order.files?.map((f: any, idx: number) => (
                        <div
                          key={f.id || idx}
                          className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-700/60 text-xs flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white truncate">
                              {idx + 1}. {f.original_name}
                            </p>
                            <div className="flex flex-wrap gap-1 mt-1 text-[10px]">
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-bold uppercase">
                                {f.color_mode}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-bold uppercase">
                                {f.paper_size}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-bold">
                                {f.sides === 'double' ? 'Double' : 'Single'}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900 font-bold text-blue-700 dark:text-blue-300">
                                {f.page_count} pgs × {f.copies}
                              </span>
                            </div>
                          </div>

                          {f.file_path && (
                            <a
                              href={
                                f.file_path.startsWith('http') || f.file_path.startsWith('/api/')
                                  ? f.file_path
                                  : `/api/upload/file?path=${encodeURIComponent(f.file_path)}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-lg bg-white dark:bg-slate-800 text-blue-600 shadow-sm border shrink-0 hover:bg-blue-50 transition"
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Actions Bar */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-end gap-2">
                    {order.status === 'paid' && (
                      <>
                        <button
                          disabled={isUpdating}
                          onClick={() => setRejectingOrder(order)}
                          className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold border border-rose-200 hover:bg-rose-100"
                        >
                          Reject
                        </button>
                        <button
                          disabled={isUpdating}
                          onClick={() => handleStatusTransition(order.id, 'accepted', { estimatedMinutes: 15 })}
                          className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                        >
                          Accept Order (15m)
                        </button>
                      </>
                    )}

                    {order.status === 'accepted' && (
                      <button
                        disabled={isUpdating}
                        onClick={() => handleStatusTransition(order.id, 'printing')}
                        className="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Start Printing</span>
                      </button>
                    )}

                    {order.status === 'printing' && (
                      <button
                        disabled={isUpdating}
                        onClick={() => handleStatusTransition(order.id, 'ready')}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Ready for Pickup</span>
                      </button>
                    )}

                    {/* Ready state: Only way to complete is entering customer OTP */}
                    {order.status === 'ready' && (
                      <button
                        onClick={() => setVerifyingOrderId(order.id)}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-md shadow-blue-500/20 flex items-center gap-1.5 transition active:scale-95"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Verify Customer OTP</span>
                      </button>
                    )}

                    {order.status === 'completed' && (
                      <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Completed & Transfer Released</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
