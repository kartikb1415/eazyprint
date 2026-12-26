'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { ShopsService } from '@/lib/shopsService';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { Shop, OrderFileItem, PriceCalculationResult } from '@/lib/types';
import {
  FileText,
  Store,
  CheckCircle2,
  Sparkles,
  CreditCard,
  ArrowRight,
  ShieldCheck,
  Clock,
  Printer,
  ChevronRight,
  Loader2,
  AlertCircle,
  Receipt,
  FileCheck,
  RotateCcw,
  Smartphone,
  Bell,
  BellRing,
} from 'lucide-react';
import { requestAndRegisterNotifications, isNotificationPermissionGranted } from '@/lib/notifications';

const DRAFT_STORAGE_KEY = 'eazyprint_order_draft';

declare global {
  interface Window {
    Razorpay: any;
  }
}

function ReviewOrderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const shopId = searchParams.get('shopId') || '';
  const { user } = useAuth();
  const customerId = user?.id || 'demo-customer-uuid';

  const [shop, setShop] = useState<Shop | null>(null);
  const [draftFiles, setDraftFiles] = useState<OrderFileItem[]>([]);
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const [orderNote, setOrderNote] = useState('');
  const [notifGranted, setNotifGranted] = useState(false);
  const [isRequestingNotif, setIsRequestingNotif] = useState(false);
  const [calculation, setCalculation] = useState<PriceCalculationResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Payment states
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'idle' | 'initiating' | 'checkout' | 'verifying' | 'paid' | 'failed'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [paidOrderDetails, setPaidOrderDetails] = useState<any | null>(null);

  // Load Razorpay checkout script
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      document.body.appendChild(script);
      return () => {
        try {
          document.body.removeChild(script);
        } catch {}
      };
    }
  }, []);

  useEffect(() => {
    async function loadData() {
      if (!shopId) {
        router.replace('/customer');
        return;
      }

      const foundShop = await ShopsService.getShopById(shopId);
      setShop(foundShop);

      try {
        const savedDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (savedDraft) {
          const draft = JSON.parse(savedDraft);
          if (draft.shopId === shopId && Array.isArray(draft.files) && draft.files.length > 0) {
            setDraftFiles(draft.files);
            setSelectedExtras(draft.selectedExtras || {});
            setOrderNote(draft.orderNote || '');

            const payloadFiles = draft.files.map((f: any) => ({
              id: f.id,
              page_count: f.page_count,
              copies: f.copies,
              color_mode: f.color_mode,
              paper_size: f.paper_size,
              sides: f.sides,
              page_range: f.page_range,
            }));

            const payloadExtras = Object.entries(draft.selectedExtras || {})
              .filter(([_, qty]) => (qty as number) > 0)
              .map(([item_key, quantity]) => ({ item_key, quantity }));

            const res = await fetch('/api/orders/calculate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                shopId,
                files: payloadFiles,
                extras: payloadExtras,
              }),
            });

            const data = await res.json();
            if (res.ok && data.calculation) {
              setCalculation(data.calculation);
            }
          } else {
            router.replace(`/customer/order/upload?shopId=${shopId}`);
            return;
          }
        } else {
          router.replace(`/customer/order/upload?shopId=${shopId}`);
          return;
        }
      } catch (e) {
        console.error('Error loading draft review:', e);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();

    // Phase 5: Live check if shop closes while customer is reviewing
    let channel: any = null;
    if (isSupabaseConfigured && supabase && shopId) {
      try {
        const channelName = `rev-shop-${shopId}-${Math.random().toString(36).slice(2, 7)}`;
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
        console.warn('Realtime subscription error in review page:', err);
      }
    }

    return () => {
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [shopId, router]);

  // Main Flow: Create Order -> Razorpay Checkout -> Server Verify -> Success
  const handleProceedToPay = async () => {
    if (!shop || draftFiles.length === 0 || isProcessingPayment) return;

    setIsProcessingPayment(true);
    setErrorMessage(null);
    setPaymentStep('initiating');

    try {
      const customerId = user?.id || 'demo-customer-uuid';
      const payloadFiles = draftFiles.map((f) => ({
        id: f.id,
        original_name: f.original_name,
        mime_type: f.mime_type,
        size_bytes: f.size_bytes,
        page_count: f.page_count,
        page_count_verified: f.page_count_verified,
        color_mode: f.color_mode,
        paper_size: f.paper_size,
        sides: f.sides,
        copies: f.copies,
        page_range: f.page_range,
        file_path: f.file_path || `order_uploads/${f.original_name}`,
        upload_token: f.upload_token,
      }));

      const payloadExtras = Object.entries(selectedExtras)
        .filter(([_, qty]) => qty > 0)
        .map(([item_key, quantity]) => ({ item_key, quantity }));

      // 1. Create order in pending_payment status
      const createOrderRes = await fetch('/api/orders/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId,
          shopId: shop.id,
          files: payloadFiles,
          extras: payloadExtras,
          note: orderNote,
        }),
      });

      const orderData = await createOrderRes.json();
      if (!createOrderRes.ok) throw new Error(orderData.error || 'Failed to initialize order.');

      const orderId = orderData.orderId;
      setActiveOrderId(orderId);

      // 2. Call create_payment Edge/API endpoint
      const paymentRes = await fetch('/api/payments/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId }),
      });

      const paymentData = await paymentRes.json();
      if (!paymentRes.ok) throw new Error(paymentData.error || 'Payment initiation failed.');

      setPaymentStep('checkout');

      // 3. Open Razorpay Checkout or Test Simulator
      if (typeof window !== 'undefined' && window.Razorpay && !paymentData.is_demo && !paymentData.key_id.includes('demo')) {
        const options = {
          key: paymentData.key_id,
          amount: paymentData.amount,
          currency: paymentData.currency,
          name: 'EazyPrint',
          description: `Print order at ${shop.name}`,
          order_id: paymentData.razorpay_order_id,
          prefill: {
            contact: user?.phone || '9876543210',
          },
          theme: {
            color: '#2563eb',
          },
          handler: async (response: any) => {
            setPaymentStep('verifying');
            try {
              const verifyRes = await fetch('/api/payments/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  order_id: orderId,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  method: 'upi',
                }),
              });

              const verifyData = await verifyRes.json();
              if (!verifyRes.ok) throw new Error(verifyData.error || 'Payment verification failed.');

              localStorage.removeItem(DRAFT_STORAGE_KEY);
              setPaidOrderDetails({
                id: orderId,
                paymentId: response.razorpay_payment_id,
                total: calculation?.total,
              });
              setPaymentStep('paid');

              // Automatically request FCM push notification permission upon order placement
              requestAndRegisterNotifications(customerId, 'customer').then((res) => {
                if (res.granted) setNotifGranted(true);
              });
            } catch (err: any) {
              setErrorMessage(err.message || 'Payment verification error.');
              setPaymentStep('failed');
            } finally {
              setIsProcessingPayment(false);
            }
          },
          modal: {
            ondismiss: () => {
              setIsProcessingPayment(false);
              setPaymentStep('idle');
              setErrorMessage('Payment was abandoned. Your order remains saved under Pending Payment.');
            },
          },
        };

        const rzpInstance = new window.Razorpay(options);
        rzpInstance.open();
      } else {
        // Direct Test Mode Simulator (Zero configuration needed)
        setTimeout(async () => {
          setPaymentStep('verifying');
          const fakePaymentId = `pay_test_${Date.now()}`;

          const verifyRes = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              order_id: orderId,
              razorpay_order_id: paymentData.razorpay_order_id,
              razorpay_payment_id: fakePaymentId,
              razorpay_signature: 'test_verified_signature',
              method: 'upi',
            }),
          });

          const verifyData = await verifyRes.json();
          if (verifyRes.ok) {
            localStorage.removeItem(DRAFT_STORAGE_KEY);
            setPaidOrderDetails({
              id: orderId,
              paymentId: fakePaymentId,
              total: calculation?.total,
            });
            setPaymentStep('paid');

            // Automatically request FCM push notification permission upon order placement
            requestAndRegisterNotifications(customerId, 'customer').then((res) => {
              if (res.granted) setNotifGranted(true);
            });
          } else {
            setErrorMessage(verifyData.error || 'Payment simulator error');
            setPaymentStep('failed');
          }
          setIsProcessingPayment(false);
        }, 1200);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Payment flow encountered an error.');
      setPaymentStep('failed');
      setIsProcessingPayment(false);
    }
  };

  if (isLoading) {
    return (
      <MobileShell hideHeader>
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-9 h-9 text-blue-600 animate-spin" />
            <p className="text-xs font-bold text-slate-500 uppercase">Calculating Verified Pricing...</p>
          </div>
        </div>
      </MobileShell>
    );
  }

  // Success Screen after Payment Captured
  if (paymentStep === 'paid' && paidOrderDetails) {
    return (
      <MobileShell hideHeader>
        <div className="flex-1 flex flex-col justify-between p-6 bg-slate-50 dark:bg-slate-900 text-center animate-fade-in">
          <div className="pt-8 flex flex-col items-center">
            <div className="w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-4 shadow-lg shadow-emerald-500/20">
              <CheckCircle2 className="w-12 h-12" />
            </div>

            <h2 className="text-2xl font-black text-slate-900 dark:text-white">
              Payment Confirmed!
            </h2>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold mt-2">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Status: Paid & Sent to Shop</span>
            </div>

            <p className="text-xs text-slate-500 mt-3 max-w-xs">
              ₹{Number(paidOrderDetails.total).toFixed(2)} received via Razorpay. Order sent to <strong>{shop?.name}</strong>.
            </p>

            {/* Receipt Summary Card */}
            <div className="w-full mt-6 p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 shadow-sm text-left space-y-2.5">
              <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-100 dark:border-slate-700">
                <span className="text-slate-400 font-medium">Order ID</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white text-[11px]">
                  {paidOrderDetails.id}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-100 dark:border-slate-700">
                <span className="text-slate-400 font-medium">Payment ID</span>
                <span className="font-mono text-slate-500 dark:text-slate-400 text-[11px]">
                  {paidOrderDetails.paymentId}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 font-medium">Total Paid</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                  ₹{Number(paidOrderDetails.total).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="w-full mt-4 p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 text-left text-xs text-blue-800 dark:text-blue-300 space-y-1">
              <p className="font-bold flex items-center gap-1">
                <span>🛡️ Marketplace Protection:</span>
              </p>
              <p className="text-[11px] leading-relaxed text-blue-700 dark:text-blue-300/80">
                Shop keeper receives order on their dashboard. If not accepted within 10 minutes or rejected, an automatic full refund will be processed to your bank.
              </p>
            </div>

            {/* FCM Push Notification Opt-in Prompt */}
            <div className="w-full mt-3 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-left flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 mt-0.5">
                  <BellRing className="w-4 h-4 animate-bounce" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {notifGranted ? 'Push Notifications Active' : 'Live Status Push Alerts'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {notifGranted
                      ? 'You will receive an alert when prints are ready.'
                      : 'Get alerted the exact minute your order is printed & ready.'}
                  </p>
                </div>
              </div>
              {!notifGranted && (
                <button
                  type="button"
                  disabled={isRequestingNotif}
                  onClick={async () => {
                    setIsRequestingNotif(true);
                    const res = await requestAndRegisterNotifications(customerId, 'customer');
                    if (res.granted) setNotifGranted(true);
                    setIsRequestingNotif(false);
                  }}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shadow-sm transition-all"
                >
                  {isRequestingNotif ? 'Enabling...' : 'Enable'}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2 pb-4">
            <button
              onClick={() => router.push('/customer/orders')}
              className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2"
            >
              <FileCheck className="w-4 h-4" />
              <span>Track in My Orders</span>
            </button>
            <button
              onClick={() => router.push('/customer')}
              className="w-full py-3 px-6 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
            >
              Back to Home
            </button>
          </div>
        </div>
      </MobileShell>
    );
  }

  return (
    <MobileShell
      headerTitle="Review & Pay"
      showBack
      onBack={() => router.push(`/customer/order/upload?shopId=${shopId}`)}
    >
      <div className="flex-1 flex flex-col bg-slate-50 dark:bg-slate-900 pb-36 overflow-y-auto">
        {/* Error notice */}
        {errorMessage && (
          <div className="m-4 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Verifying / Processing status indicator */}
        {(paymentStep === 'initiating' || paymentStep === 'verifying') && (
          <div className="m-4 p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 text-blue-700 dark:text-blue-300 text-xs flex items-center gap-2.5 font-medium">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-blue-600" />
            <span>
              {paymentStep === 'initiating' ? 'Creating Razorpay order session...' : 'Confirming payment with bank & webhook...'}
            </span>
          </div>
        )}

        {/* Shop Info Card */}
        <div className="p-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{shop?.name}</h3>
                <p className="text-[11px] text-slate-500 line-clamp-1">{shop?.address}</p>
              </div>
            </div>
            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
              Open
            </span>
          </div>
        </div>

        {/* Documents Summary */}
        <div className="px-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Documents to Print ({draftFiles.length})
            </span>
            <button
              onClick={() => router.push(`/customer/order/upload?shopId=${shopId}`)}
              className="text-xs font-bold text-blue-600 dark:text-blue-400"
            >
              Edit
            </button>
          </div>

          <div className="space-y-2.5">
            {draftFiles.map((file, idx) => {
              const breakdown = calculation?.files_breakdown[idx];

              return (
                <div
                  key={file.id}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-sm space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {file.original_name}
                      </p>
                    </div>
                    <span className="font-black text-xs text-slate-900 dark:text-white shrink-0">
                      ₹{breakdown ? breakdown.line_total.toFixed(2) : '--'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 font-bold text-slate-700 dark:text-slate-200 uppercase">
                      {file.color_mode === 'color' ? '🎨 Color' : '📄 B&W'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 font-bold text-slate-700 dark:text-slate-200 uppercase">
                      {file.paper_size.toUpperCase()}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 font-bold text-slate-700 dark:text-slate-200">
                      {file.sides === 'double' ? 'Double Sided' : 'Single Sided'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 font-bold text-blue-700 dark:text-blue-300">
                      {file.page_count} pgs × {file.copies} {file.copies === 1 ? 'copy' : 'copies'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Extras Summary */}
        {calculation?.extras_breakdown && calculation.extras_breakdown.length > 0 && (
          <div className="p-4 space-y-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
              Finishing & Extras
            </span>
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 space-y-2">
              {calculation.extras_breakdown.map((ext) => (
                <div key={ext.item_key} className="flex justify-between items-center text-xs">
                  <span className="text-slate-600 dark:text-slate-400 capitalize">
                    {ext.item_key.replace('_', ' ')} (Qty: {ext.quantity})
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    ₹{ext.line_total.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Note Summary */}
        {orderNote && (
          <div className="px-4 pb-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-1">
              Instructions
            </span>
            <p className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400 italic">
              &quot;{orderNote}&quot;
            </p>
          </div>
        )}

        {/* Itemized Price Breakdown */}
        <div className="p-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white mb-2 pb-1 border-b border-slate-100 dark:border-slate-700">
              <Receipt className="w-4 h-4 text-blue-600" />
              <span>Price Breakdown</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Print Subtotal</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                ₹{calculation ? calculation.subtotal.toFixed(2) : '0.00'}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Platform Service Fee (5%)</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                ₹{calculation ? calculation.platform_fee.toFixed(2) : '0.00'}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex justify-between items-baseline">
              <span className="font-black text-sm text-slate-900 dark:text-white">Total Amount</span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                ₹{calculation ? calculation.total.toFixed(2) : '0.00'}
              </span>
            </div>
          </div>
        </div>

        {/* Payment Methods Pill */}
        <div className="px-4 pb-4">
          <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-600" />
              <span className="font-bold text-slate-700 dark:text-slate-300">Accepted Payments:</span>
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              UPI (GPay / PhonePe / Paytm), Cards, NetBanking
            </span>
          </div>
        </div>

        {/* Fixed Bottom CTA: Proceed to Pay */}
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 max-w-[430px] mx-auto z-30 shadow-lg">
          {shop && !shop.is_open ? (
            <button
              disabled
              className="w-full py-4 px-6 rounded-2xl bg-slate-300 dark:bg-slate-800 text-slate-500 font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed shadow-inner"
            >
              <span>Shop is Currently Closed</span>
            </button>
          ) : (
            <button
              disabled={isProcessingPayment}
              onClick={handleProceedToPay}
              className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25 transition-all disabled:opacity-50"
            >
              {isProcessingPayment ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Confirming payment...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Pay via Razorpay • ₹{calculation?.total.toFixed(2) || '0.00'}</span>
                </>
              )}
            </button>
          )}
          <p className="text-[10px] text-center text-slate-400 mt-2">
            🔒 256-bit encrypted Razorpay checkout • Instant refund if order rejected
          </p>
        </div>
      </div>
    </MobileShell>
  );
}

export default function ReviewOrderPage() {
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
      <ReviewOrderContent />
    </Suspense>
  );
}
