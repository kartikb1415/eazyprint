'use client';

import React, { useState, useEffect } from 'react';
import { Order } from '@/lib/types';
import { stopNewOrderAlarm } from '@/lib/audioAlert';
import {
  BellRing,
  Clock,
  CheckCircle2,
  XCircle,
  FileText,
  AlertTriangle,
  IndianRupee,
  VolumeX,
} from 'lucide-react';

interface NewOrderAlertModalProps {
  order: Order | null;
  onAccept: (orderId: string, estimatedMinutes: number) => void;
  onReject: (orderId: string, reason: string) => void;
  onDismiss: () => void;
}

export function NewOrderAlertModal({
  order,
  onAccept,
  onReject,
  onDismiss,
}: NewOrderAlertModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(600); // 10 minutes (600s)
  const [estimatedMinutes, setEstimatedMinutes] = useState(15);
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [rejectReason, setRejectReason] = useState('Out of paper / Toner issue');

  useEffect(() => {
    if (!order) return;

    // Calculate time left based on order.created_at
    const createdTime = new Date(order.created_at).getTime();
    const expiresAt = createdTime + 10 * 60 * 1000;
    const diffSeconds = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
    setSecondsLeft(diffSeconds > 0 ? diffSeconds : 600);

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          stopNewOrderAlarm();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(timer);
      stopNewOrderAlarm();
    };
  }, [order]);

  if (!order) return null;

  const handleMute = () => {
    stopNewOrderAlarm();
  };

  const handleAcceptClick = () => {
    stopNewOrderAlarm();
    onAccept(order.id, estimatedMinutes);
    onDismiss();
  };

  const handleRejectClick = () => {
    stopNewOrderAlarm();
    onReject(order.id, rejectReason);
    onDismiss();
  };

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const timeFormatted = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border-2 border-amber-500 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Urgent Animated Header */}
        <div className="bg-gradient-to-r from-amber-500 to-orange-600 p-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-white"></span>
            </span>
            <div className="flex items-center gap-1.5 font-black text-base uppercase tracking-wider">
              <BellRing className="w-5 h-5 animate-bounce" />
              <span>New Print Order!</span>
            </div>
          </div>

          <button
            onClick={handleMute}
            title="Silence Alarm"
            className="px-2.5 py-1 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold flex items-center gap-1 backdrop-blur-sm"
          >
            <VolumeX className="w-3.5 h-3.5" />
            <span>Mute</span>
          </button>
        </div>

        {/* 10-Minute Auto-Reject Countdown Bar */}
        <div className="bg-amber-100 dark:bg-amber-950/60 px-4 py-2 flex items-center justify-between text-xs text-amber-900 dark:text-amber-200 font-bold border-b border-amber-200 dark:border-amber-900">
          <span className="flex items-center gap-1">
            <Clock className="w-4 h-4 text-amber-700" />
            <span>Auto-rejects in:</span>
          </span>
          <span className="font-mono text-sm px-2 py-0.5 rounded-lg bg-amber-200 dark:bg-amber-900 font-black text-amber-900 dark:text-amber-100">
            {timeFormatted}
          </span>
        </div>

        {/* Order Details Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="flex items-start justify-between">
            <div>
              <span className="font-mono text-xs text-slate-400">Order ID</span>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                #{order.id}
              </h3>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-400 block">Total Amount</span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 flex items-center justify-end">
                ₹{Number(order.total).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Files Summary */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 space-y-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
              Job Summary ({order.files?.length || 1} Documents)
            </span>
            {order.files?.map((f, i) => (
              <div key={f.id || i} className="text-xs flex items-center justify-between font-medium">
                <span className="truncate max-w-[200px] text-slate-800 dark:text-slate-200">
                  {i + 1}. {f.original_name}
                </span>
                <span className="text-slate-500">
                  {f.page_count} pgs • {f.color_mode.toUpperCase()} • {f.copies}x
                </span>
              </div>
            ))}
          </div>

          {/* Estimated Ready Time Picker */}
          {!showRejectInput && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Estimated Pickup Time:
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[10, 15, 30].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setEstimatedMinutes(mins)}
                    className={`py-2 text-xs font-bold rounded-xl border transition ${
                      estimatedMinutes === mins
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {mins} mins
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Reject Reason input if selected */}
          {showRejectInput && (
            <div className="space-y-2 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200">
              <label className="text-xs font-bold text-rose-800 dark:text-rose-200 block">
                Reason for Rejection:
              </label>
              <select
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full text-xs p-2 rounded-xl border border-rose-300 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="Out of paper / Toner issue">Out of paper / Toner issue</option>
                <option value="Shop currently overwhelmed with rush">Shop currently overwhelmed with rush</option>
                <option value="Unsupported document size / binding unavailable">Unsupported document size / binding</option>
                <option value="Closing early for emergency">Closing early for emergency</option>
              </select>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
          {!showRejectInput ? (
            <>
              <button
                onClick={() => setShowRejectInput(true)}
                className="flex-1 py-3.5 px-4 rounded-2xl bg-rose-100 hover:bg-rose-200 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-bold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <XCircle className="w-4 h-4" />
                <span>Reject</span>
              </button>

              <button
                onClick={handleAcceptClick}
                className="flex-[2] py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/30 transition transform active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Accept Order ({estimatedMinutes}m)</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setShowRejectInput(false)}
                className="flex-1 py-3 px-3 rounded-2xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                onClick={handleRejectClick}
                className="flex-[2] py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
              >
                Confirm Reject & Auto-Refund
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
