'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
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
  Download,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  ShoppingBag,
  Loader2,
  Bell,
  Search,
  KeyRound,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';

export default function ShopPcDashboardPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [shop, setShop] = useState<any | null>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<'all' | 'new' | 'printing' | 'ready' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Modals
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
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
    fetchOrders();
  }, [fetchOrders]);

  // Realtime hook
  const { status: realtimeStatus, newOrderAlert, dismissNewOrderAlert } = useShopRealtimeOrders(
    shop?.id,
    fetchOrders
  );

  // Status transitions
  const handleTransition = async (orderId: string, newStatus: OrderStatus, extra?: any) => {
    setUpdatingOrderId(orderId);
    try {
      const res = await fetch('/api/shops/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          shopId: shop?.id,
          newStatus,
          ...extra,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update order status.');
      fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Status transition error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // 1-Click Print & Audit Logging
  const handlePrintFile = async (orderId: string, file: any) => {
    // Audit log
    try {
      await fetch('/api/orders/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          actorId: user?.id || 'shop-owner',
          actorRole: 'shop_owner',
          action: 'print',
          fileId: file.id,
        }),
      });
    } catch (err) {
      console.warn('Audit log error:', err);
    }

    // Open file in new tab and invoke browser print
    if (file.file_path) {
      const printWindow = window.open(file.file_path, '_blank');
      if (printWindow) {
        printWindow.focus();
      }
    }
  };

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (activeFilter === 'new') if (o.status !== 'paid') return false;
      if (activeFilter === 'printing') if (o.status !== 'accepted' && o.status !== 'printing') return false;
      if (activeFilter === 'ready') if (o.status !== 'ready') return false;
      if (activeFilter === 'completed') if (o.status !== 'completed') return false;

      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchesId = o.id.toLowerCase().includes(q);
        const matchesCustomer = (o.customer_name || '').toLowerCase().includes(q);
        const matchesPhone = (o.customer_phone || '').includes(q);
        if (!matchesId && !matchesCustomer && !matchesPhone) return false;
      }
      return true;
    });
  }, [orders, activeFilter, searchQuery]);

  const counts = useMemo(() => {
    return {
      all: orders.length,
      new: orders.filter((o) => o.status === 'paid').length,
      printing: orders.filter((o) => o.status === 'accepted' || o.status === 'printing').length,
      ready: orders.filter((o) => o.status === 'ready').length,
      completed: orders.filter((o) => o.status === 'completed').length,
    };
  }, [orders]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Real-time New Order Banner Modal */}
      {newOrderAlert && (
        <NewOrderAlertModal
          order={newOrderAlert}
          onAccept={(orderId, mins) => handleTransition(orderId, 'accepted', { estimatedMinutes: mins })}
          onReject={(orderId, reason) => handleTransition(orderId, 'rejected', { rejectionReason: reason })}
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
            fetchOrders();
            setVerifyingOrderId(null);
          }}
        />
      )}

      {/* Top Navbar */}
      <header className="h-16 border-b border-slate-800 bg-slate-900/80 backdrop-blur px-6 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center font-black text-white shadow-lg shadow-blue-500/20">
            <Printer className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-white flex items-center gap-2">
              <span>{shop?.name || 'EazyPrint Merchant'}</span>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
                PC Dashboard
              </span>
            </h1>
            <p className="text-xs text-slate-400">Live Print Terminal • Auto-syncing</p>
          </div>
        </div>

        {/* Realtime Status Indicator & Actions */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-xs">
            {realtimeStatus === 'connected' ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-emerald-400 font-bold">Live Stream Active</span>
              </>
            ) : (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping" />
                <span className="text-amber-400 font-bold">Auto-Syncing (30s)</span>
              </>
            )}
          </div>

          <button
            onClick={() => router.push('/shop')}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
          >
            Mobile View
          </button>
        </div>
      </header>

      {/* Counter Stat Bar */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 p-6 pb-2">
        <button
          onClick={() => setActiveFilter('new')}
          className={`p-4 rounded-2xl border text-left transition transform hover:-translate-y-0.5 ${
            activeFilter === 'new'
              ? 'bg-amber-500/20 border-amber-500/50 shadow-lg shadow-amber-500/10'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-400">New Paid Orders</span>
            <span className="text-2xl font-black text-amber-300 font-mono">{counts.new}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Requires shop acceptance</p>
        </button>

        <button
          onClick={() => setActiveFilter('printing')}
          className={`p-4 rounded-2xl border text-left transition transform hover:-translate-y-0.5 ${
            activeFilter === 'printing'
              ? 'bg-indigo-500/20 border-indigo-500/50 shadow-lg shadow-indigo-500/10'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-400">Printing Queue</span>
            <span className="text-2xl font-black text-indigo-300 font-mono">{counts.printing}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Jobs currently printing</p>
        </button>

        <button
          onClick={() => setActiveFilter('ready')}
          className={`p-4 rounded-2xl border text-left transition transform hover:-translate-y-0.5 ${
            activeFilter === 'ready'
              ? 'bg-emerald-500/20 border-emerald-500/50 shadow-lg shadow-emerald-500/10'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-400">Ready for Pickup</span>
            <span className="text-2xl font-black text-emerald-300 font-mono">{counts.ready}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Awaiting customer OTP</p>
        </button>

        <button
          onClick={() => setActiveFilter('completed')}
          className={`p-4 rounded-2xl border text-left transition transform hover:-translate-y-0.5 ${
            activeFilter === 'completed'
              ? 'bg-slate-700/40 border-slate-600'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300">Completed</span>
            <span className="text-2xl font-black text-slate-200 font-mono">{counts.completed}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Payout released</p>
        </button>

        <button
          onClick={() => setActiveFilter('all')}
          className={`p-4 rounded-2xl border text-left transition transform hover:-translate-y-0.5 ${
            activeFilter === 'all'
              ? 'bg-blue-500/20 border-blue-500/50'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-400">Total Orders</span>
            <span className="text-2xl font-black text-white font-mono">{counts.all}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">All history</p>
        </button>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 p-6 space-y-4">
        {/* Search bar */}
        <div className="flex items-center gap-3">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search by Order #ID, customer name, or phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500"
            />
          </div>

          <button
            onClick={fetchOrders}
            className="px-4 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <RefreshCw className="w-3.5 h-3.5 text-blue-400" />
            <span>Sync</span>
          </button>
        </div>

        {/* Orders Table / Cards */}
        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
            <span className="text-xs font-bold text-slate-500">Connecting to Print Terminal...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-24 text-center space-y-3 bg-slate-900/50 rounded-3xl border border-slate-900">
            <ShoppingBag className="w-12 h-12 text-slate-700 mx-auto" />
            <h3 className="text-base font-bold text-slate-300">No Orders in this view</h3>
            <p className="text-xs text-slate-500">Live incoming print orders will appear here automatically.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {filteredOrders.map((order) => {
              const isUpdating = updatingOrderId === order.id;
              const netPayout = Number(order.total) - Number(order.platform_fee || 0);

              return (
                <div
                  key={order.id}
                  className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 hover:border-slate-700 transition"
                >
                  {/* Order Card Header */}
                  <div className="flex items-start justify-between border-b border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-black text-white">#{order.id}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            order.status === 'paid'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : order.status === 'accepted'
                              ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                              : order.status === 'printing'
                              ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                              : order.status === 'ready'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-400">
                        <span>Customer: <strong className="text-white">{order.customer_name || 'Customer'}</strong></span>
                        {order.customer_phone && (
                          <a
                            href={`tel:${order.customer_phone}`}
                            className="text-blue-400 hover:underline flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{order.customer_phone}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-lg font-black text-emerald-400 block">
                        ₹{Number(order.total).toFixed(2)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Net Payout: ₹{netPayout.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Documents & Print Settings ("Print from Dashboard" Core Feature) */}
                  <div className="space-y-2.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                      Documents to Print ({order.files?.length || 0})
                    </span>

                    {order.files_deleted_at ? (
                      <div className="p-3 rounded-2xl bg-slate-800/60 border border-slate-800 text-slate-400 text-xs flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span>Files deleted for your privacy (24-hour DPDP compliance).</span>
                      </div>
                    ) : (
                      order.files?.map((f: any, idx: number) => (
                        <div
                          key={f.id || idx}
                          className="p-3 rounded-2xl bg-slate-950 border border-slate-800/80 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              {idx + 1}. {f.original_name}
                            </p>
                            {/* Clear Print Settings beside document */}
                            <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px]">
                              <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold uppercase">
                                {f.color_mode === 'color' ? '🎨 COLOR' : '🖤 B&W'}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold uppercase">
                                {f.paper_size?.toUpperCase() || 'A4'}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">
                                {f.sides === 'double' ? 'Double Sided' : 'Single Sided'}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold">
                                {f.page_count} pgs × {f.copies} copies
                              </span>
                            </div>
                          </div>

                          {/* 1-Click Print & Open Button */}
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => handlePrintFile(order.id, f)}
                              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-600/20 transition active:scale-95"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>1-Click Print</span>
                            </button>
                            {f.file_path && (
                              <a
                                href={f.file_path}
                                download
                                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                                title="Download File"
                              >
                                <Download className="w-4 h-4" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Status Lifecycle Actions */}
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      Placed: {new Date(order.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </span>

                    <div className="flex items-center gap-2">
                      {order.status === 'paid' && (
                        <button
                          disabled={isUpdating}
                          onClick={() => handleTransition(order.id, 'accepted', { estimatedMinutes: 15 })}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-md shadow-emerald-600/20 transition"
                        >
                          Accept Order (15m)
                        </button>
                      )}

                      {order.status === 'accepted' && (
                        <button
                          disabled={isUpdating}
                          onClick={() => handleTransition(order.id, 'printing')}
                          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black shadow-md shadow-purple-600/20 transition"
                        >
                          Start Printing
                        </button>
                      )}

                      {order.status === 'printing' && (
                        <button
                          disabled={isUpdating}
                          onClick={() => handleTransition(order.id, 'ready')}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-md shadow-emerald-600/20 transition"
                        >
                          Mark Ready for Pickup
                        </button>
                      )}

                      {order.status === 'ready' && (
                        <button
                          onClick={() => setVerifyingOrderId(order.id)}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-blue-600/20 transition active:scale-95"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Verify Pickup OTP</span>
                        </button>
                      )}

                      {order.status === 'completed' && (
                        <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Completed & Payout Released</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
