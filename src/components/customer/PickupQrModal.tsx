'use client';

import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  KeyRound,
  ShieldCheck,
  Clock,
  Loader2,
  Store,
} from 'lucide-react';

interface PickupQrModalProps {
  orderId: string;
  customerId: string;
  shopName?: string;
  isOpen: boolean;
  onClose: () => void;
}

export function PickupQrModal({
  orderId,
  customerId,
  shopName,
  isOpen,
  onClose,
}: PickupQrModalProps) {
  const [otp, setOtp] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !orderId || !customerId) return;

    let isMounted = true;
    async function fetchPickupCode() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/pickup/code?orderId=${encodeURIComponent(orderId)}&customerId=${encodeURIComponent(customerId)}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to fetch pickup code.');

        if (isMounted) {
          setOtp(data.otp);
          // Generate QR code data URL
          const url = await QRCode.toDataURL(data.qr_payload, {
            width: 240,
            margin: 2,
            color: {
              dark: '#0f172a',
              light: '#ffffff',
            },
          });
          setQrDataUrl(url);
        }
      } catch (err: any) {
        if (isMounted) setError(err.message || 'Error generating QR.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    fetchPickupCode();

    return () => {
      isMounted = false;
    };
  }, [isOpen, orderId, customerId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-center">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-left">
            <Store className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
              {shopName || 'Pickup Verification'}
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 font-bold"
          >
            ×
          </button>
        </div>

        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <span className="text-xs font-bold text-slate-400">Loading Pickup Code...</span>
          </div>
        ) : error ? (
          <div className="p-4 rounded-2xl bg-rose-50 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Show this 4-digit code at the counter
              </span>
              <div className="my-2 p-3 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border-2 border-dashed border-blue-500/50 inline-block px-8">
                <span className="font-mono text-3xl font-black text-blue-600 tracking-[0.25em]">
                  {otp}
                </span>
              </div>
            </div>

            {/* QR Code */}
            {qrDataUrl && (
              <div className="flex flex-col items-center">
                <div className="p-3 bg-white rounded-2xl shadow-sm border border-slate-200">
                  <img
                    src={qrDataUrl}
                    alt="Pickup QR Code"
                    className="w-48 h-48 rounded-xl object-contain"
                  />
                </div>
                <span className="text-[11px] text-slate-400 mt-2 font-medium">
                  Or let the shopkeeper scan this QR code
                </span>
              </div>
            )}

            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium flex items-center gap-2 text-left">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>
                Once verified, your printed documents will be handed to you and order marked completed.
              </span>
            </div>
          </div>
        )}

        <button
          onClick={onClose}
          className="w-full py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold"
        >
          Close
        </button>
      </div>
    </div>
  );
}
