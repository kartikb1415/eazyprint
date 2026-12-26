'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { Order, OrderStatus } from '@/lib/types';
import { useCustomerRealtimeOrders } from '@/lib/useRealtime';
import { PickupQrModal } from '@/components/customer/PickupQrModal';
import { OrderRatingModal } from '@/components/customer/OrderRatingModal';
import {
  FileText,
  Store,
  Clock,
  Printer,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Receipt,
  RotateCcw,
  Loader2,
  ShoppingBag,
  ArrowRight,
  Phone,
  Layers,
  CreditCard,
  QrCode,
  KeyRound,
  Star,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

function MyOrdersContent() {
  const router = useRouter();
  const { user } = useAuth();

  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'completed'>('all');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Phase 5 Modals
  const [activeQrOrder, setActiveQrOrder] = useState<any | null>(null);
  const [activeRatingOrder, setActiveRatingOrder] = useState<any | null>(null);

  const customerId = user?.id || 'demo-customer-uuid';

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders?customerId=${encodeURIComponent(customerId)}`);
      const data = await res.json();
      if (res.ok && data.orders) {
        setOrders(data.orders);
      }
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setIsLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Phase 5 Real-time updates subscription
  const { status: realtimeStatus } = useCustomerRealtimeOrders(customerId, fetchOrders);

  const handleCancelOrder = async (orderId: string) => {
    if (!confirm('Are you sure you want to cancel this pending order?')) return;

    setCancellingOrderId(orderId);
    setStatusMessage(null);

    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          action: 'cancel',
          customerId,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to cancel order.');

      setStatusMessage('Order has been successfully cancelled.');
      fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Could not cancel order.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'pending_payment':
        return {
          label: 'Pending Payment',
          icon: Clock,
          className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200',
        };
      case 'paid':
        return {
          label: 'Paid - Shop Notified',
          icon: CheckCircle2,
          className: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200',
        };
      case 'accepted':
        return {
          label: 'Accepted',
          icon: CheckCircle2,
          className: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200',
        };
      case 'printing':
        return {
          label: 'Printing Now',
          icon: Printer,
          className: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200',
        };
      case 'ready':
        return {
          label: 'Ready for Pickup 📄',
          icon: CheckCircle2,
          className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 font-black',
        };
      case 'completed':
        return {
          label: 'Completed',
          icon: CheckCircle2,
          className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200',
        };
      case 'cancelled':
        return {
          label: 'Cancelled',
          icon: XCircle,
          className: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border-rose-200',
        };
      case 'rejected':
        return {
          label: 'Rejected (Refunded)',
          icon: RotateCcw,
          className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200',
        };
      default:
        return {
          label: status,
          icon: Clock,
          className: 'bg-slate-100 text-slate-700 border-slate-200',
        };
    }
  };

  // Stepper steps
  const steps: OrderStatus[] = ['paid', 'accepted', 'printing', 'ready', 'completed'];

  const getStepIndex = (status: OrderStatus) => {
    const idx = steps.indexOf(status);
    return idx >= 0 ? idx : -1;
  };

  const filteredOrders = orders.filter((o) => {
    if (filterTab === 'active') {
      return ['pending_payment', 'paid', 'accepted', 'printing', 'ready'].includes(o.status);
    }
    if (filterTab === 'completed') {
      return ['completed', 'cancelled', 'rejected'].includes(o.status);
    }
    return true;
  });

  return (
    <MobileShell
      headerTitle="My Print Orders"
      showBack
      onBack={() => router.push('/customer')}
    >
      {/* Pickup QR & 4-Digit OTP Modal */}
      {activeQrOrder && (
        <PickupQrModal
          orderId={activeQrOrder.id}
          customerId={customerId}
          shopName={activeQrOrder.shop_name}
          isOpen={Boolean(activeQrOrder)}
          onClose={() => setActiveQrOrder(null)}
        />
      )}

      {/* Order Rating Modal */}
      {activeRatingOrder && (
        <OrderRatingModal
          orderId={activeRatingOrder.id}
          customerId={customerId}
          shopId={activeRatingOrder.shop_id}
          shopName={activeRatingOrder.shop_name}
          isOpen={Boolean(activeRatingOrder)}
          onClose={() => setActiveRatingOrder(null)}
          onRated={(rating, comment) => {
            fetchOrders();
            setActiveRatingOrder(null);
          }}
        />
      )}

      <div className="flex-1 flex flex-col bg-slate-50 dark:bg-slate-900 pb-20 overflow-y-auto">
        {/* Real-time Status Connection Bar */}
        <div className="px-4 py-2 bg-slate-900 text-white flex items-center justify-between text-xs border-b border-slate-800">
          <div className="flex items-center gap-2">
            {realtimeStatus === 'connected' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold text-emerald-400 text-[11px]">Live Order Tracker Active</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                <span className="font-bold text-amber-300 text-[11px]">Syncing with shop (Auto 30s)</span>
              </>
            )}
          </div>
          <span className="text-[10px] text-slate-400 font-mono">No Refresh Needed</span>
        </div>

        {/* Status notification */}
        {statusMessage && (
          <div className="m-4 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-800 dark:text-emerald-300 text-xs flex items-center justify-between">
            <span>{statusMessage}</span>
            <button onClick={() => setStatusMessage(null)} className="font-bold">×</button>
          </div>
        )}

        {/* Filter Tabs */}
        <div className="p-4 pb-2">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-700">
            <button
              onClick={() => setFilterTab('all')}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition ${
                filterTab === 'all'
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              All ({orders.length})
            </button>
            <button
              onClick={() => setFilterTab('active')}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition ${
                filterTab === 'active'
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Live Queue ({orders.filter((o) => ['pending_payment', 'paid', 'accepted', 'printing', 'ready'].includes(o.status)).length})
            </button>
            <button
              onClick={() => setFilterTab('completed')}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition ${
                filterTab === 'completed'
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Done ({orders.filter((o) => ['completed', 'cancelled', 'rejected'].includes(o.status)).length})
            </button>
          </div>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center p-12">
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-xs font-bold text-slate-400 uppercase">Connecting to live updates...</p>
            </div>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shadow-inner">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">No Orders Found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                {filterTab === 'all'
                  ? 'You haven\'t placed any print orders yet.'
                  : `No orders in '${filterTab}' state.`}
              </p>
            </div>
            <button
              onClick={() => router.push('/customer')}
              className="py-3 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20"
            >
              Find Nearby Shops
            </button>
          </div>
        ) : (
          <div className="p-4 space-y-3.5">
            {filteredOrders.map((order) => {
              const badge = getStatusBadge(order.status);
              const BadgeIcon = badge.icon;
              const currentStepIdx = getStepIndex(order.status);
              const isLive = ['paid', 'accepted', 'printing', 'ready'].includes(order.status);

              return (
                <div
                  key={order.id}
                  className="rounded-3xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-sm overflow-hidden p-4 space-y-3.5 transition"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                        <Store className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-900 dark:text-white line-clamp-1">
                          {order.shop_name}
                        </h4>
                        <span className="font-mono text-[10px] text-slate-400">
                          #{order.id}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black border ${badge.className}`}
                    >
                      <BadgeIcon className="w-3 h-3" />
                      <span>{badge.label}</span>
                    </span>
                  </div>

                  {/* Real-time Order Progress Stepper (Paid -> Accepted -> Printing -> Ready -> Completed) */}
                  {isLive && (
                    <div className="py-2 px-1">
                      <div className="flex items-center justify-between relative">
                        {/* Connecting background bar */}
                        <div className="absolute left-3 right-3 top-3 h-0.5 bg-slate-200 dark:bg-slate-700 -z-0" />
                        {/* Active fill bar */}
                        <div
                          className="absolute left-3 top-3 h-0.5 bg-emerald-500 -z-0 transition-all duration-500"
                          style={{
                            width: `${(Math.min(currentStepIdx, 3) / 3) * 100}%`,
                          }}
                        />

                        {['Paid', 'Accepted', 'Printing', 'Ready'].map((stepLabel, sIdx) => {
                          const isDone = sIdx <= currentStepIdx;
                          const isCurrent = sIdx === currentStepIdx;

                          return (
                            <div key={stepLabel} className="flex flex-col items-center gap-1 z-10">
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                                  isDone
                                    ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-200 dark:ring-emerald-950'
                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                                }`}
                              >
                                {isDone ? '✓' : sIdx + 1}
                              </div>
                              <span
                                className={`text-[9px] font-extrabold uppercase ${
                                  isCurrent
                                    ? 'text-emerald-600 dark:text-emerald-400 font-black'
                                    : 'text-slate-400'
                                }`}
                              >
                                {stepLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Estimated Ready Time Countdown if configured */}
                  {order.status === 'accepted' && order.estimated_ready_at && (
                    <div className="p-2.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 text-xs flex items-center justify-between text-indigo-900 dark:text-indigo-200">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Clock className="w-4 h-4 text-indigo-600 animate-spin" />
                        <span>Estimated Ready:</span>
                      </div>
                      <span className="font-bold">
                        {new Date(order.estimated_ready_at).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  )}

                  {/* Ready State: 4-digit Pickup code + QR button */}
                  {order.status === 'ready' && (
                    <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border-2 border-emerald-500/40 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">
                          Your Pickup Code:
                        </span>
                        <span className="font-mono text-2xl font-black text-emerald-600 tracking-wider">
                          {order.pickup_otp || '••••'}
                        </span>
                      </div>

                      <button
                        onClick={() => setActiveQrOrder(order)}
                        className="py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md shadow-emerald-600/30 flex items-center gap-1.5 transition active:scale-95"
                      >
                        <QrCode className="w-4 h-4" />
                        <span>Show QR Code</span>
                      </button>
                    </div>
                  )}

                  {/* Order summary info */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700 text-xs">
                    <div className="text-slate-500 space-x-1">
                      <span>{order.files_count || 1} {order.files_count === 1 ? 'doc' : 'docs'}</span>
                      <span>•</span>
                      <span>{new Date(order.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <span className="font-black text-sm text-slate-900 dark:text-white text-emerald-600 dark:text-emerald-400">
                      ₹{Number(order.total).toFixed(2)}
                    </span>
                  </div>

                  {/* File privacy badge if deleted */}
                  {order.files_deleted_at && (
                    <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700/60 text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Files deleted for your privacy (24-hour cleanup).</span>
                    </div>
                  )}

                  {/* Pending payment actions */}
                  {order.status === 'pending_payment' && (
                    <div className="pt-2 flex items-center justify-between gap-2">
                      <button
                        onClick={() => router.push(`/customer/order/review?shopId=${order.shop_id}`)}
                        className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Retry Payment</span>
                      </button>

                      <button
                        disabled={cancellingOrderId === order.id}
                        onClick={() => handleCancelOrder(order.id)}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold border border-rose-200 dark:border-rose-900 transition flex items-center gap-1 disabled:opacity-50"
                      >
                        {cancellingOrderId === order.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        <span>Cancel Order</span>
                      </button>
                    </div>
                  )}

                  {/* Rejected / Refunded Notice */}
                  {order.status === 'rejected' && (
                    <div className="p-2.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200/80 text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5">
                      <span className="font-bold flex items-center gap-1">
                        <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                        <span>Refund Initiated (₹{Number(order.total).toFixed(2)})</span>
                      </span>
                      <p className="text-[10px] text-rose-600/90 dark:text-rose-300/80">
                        Full refund will be credited to your original payment method in 5-7 working days.
                      </p>
                    </div>
                  )}

                  {/* Completed State: Rate Shop prompt */}
                  {order.status === 'completed' && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
                      {order.review_rating ? (
                        <div className="flex items-center gap-1 text-xs text-amber-500 font-bold">
                          <Star className="w-4 h-4 fill-amber-400" />
                          <span>Rated {order.review_rating}/5</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => setActiveRatingOrder(order)}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1.5 border border-amber-200 transition"
                        >
                          <Star className="w-3.5 h-3.5 text-amber-500" />
                          <span>Rate Print Quality</span>
                        </button>
                      )}

                      <span className="text-[11px] text-slate-400 font-medium">
                        Picked up successfully
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}

export default function MyOrdersPage() {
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
      <MyOrdersContent />
    </Suspense>
  );
}
