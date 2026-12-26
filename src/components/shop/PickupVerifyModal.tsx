'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  QrCode,
  KeyRound,
  AlertCircle,
  Loader2,
  CheckCircle2,
  XCircle,
  Lock,
} from 'lucide-react';

interface PickupVerifyModalProps {
  orderId: string;
  shopId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (orderId: string) => void;
}

export function PickupVerifyModal({
  orderId,
  shopId,
  isOpen,
  onClose,
  onSuccess,
}: PickupVerifyModalProps) {
  const [otp, setOtp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [showQrInput, setShowQrInput] = useState(false);
  const [qrRawPayload, setQrRawPayload] = useState('');

  if (!isOpen) return null;

  const handleVerify = async (candidateOtp: string) => {
    if (!candidateOtp || candidateOtp.length !== 4) {
      setErrorMessage('Please enter the full 4-digit code.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/pickup/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          shopId,
          otp: candidateOtp,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.error === 'MAX_ATTEMPTS_EXCEEDED' || data.error === 'LOCKED_OUT') {
          setIsLocked(true);
          setLockMessage(data.message || 'Verification locked for 10 minutes due to 5 failed attempts.');
        } else if (data.attempts_left !== undefined) {
          setAttemptsLeft(data.attempts_left);
          setErrorMessage(data.message || `Wrong code. ${data.attempts_left} attempts remaining.`);
        } else {
          setErrorMessage(data.message || data.error || 'Verification failed.');
        }
        return;
      }

      // Success
      onSuccess(orderId);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Network error during verification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQrPayloadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(qrRawPayload);
      if (parsed.otp) {
        setOtp(parsed.otp);
        handleVerify(parsed.otp);
      } else {
        setErrorMessage('QR payload does not contain a valid pickup code.');
      }
    } catch {
      // If scanned text is just the 4-digit code
      if (/^\d{4}$/.test(qrRawPayload.trim())) {
        setOtp(qrRawPayload.trim());
        handleVerify(qrRawPayload.trim());
      } else {
        setErrorMessage('Invalid QR scan format.');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-black text-sm">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <span>Verify Customer Pickup</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 font-bold"
          >
            ×
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Order <span className="font-mono font-bold text-slate-700 dark:text-slate-300">#{orderId}</span>.
          Ask customer for the 4-digit code shown on their screen to complete pickup and release payment.
        </p>

        {isLocked ? (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 text-center space-y-2">
            <Lock className="w-8 h-8 text-rose-600 mx-auto" />
            <h4 className="text-xs font-black text-rose-800 dark:text-rose-200 uppercase">
              Verification Locked
            </h4>
            <p className="text-xs text-rose-700 dark:text-rose-300">{lockMessage}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* 4-Digit PIN input */}
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-2">
                Enter 4-Digit Pickup OTP:
              </label>
              <div className="flex items-center justify-center gap-2">
                {[0, 1, 2, 3].map((idx) => (
                  <input
                    key={idx}
                    id={`otp-box-${idx}`}
                    type="text"
                    maxLength={1}
                    value={otp[idx] || ''}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      const next = otp.split('');
                      next[idx] = val;
                      const newOtp = next.join('').substring(0, 4);
                      setOtp(newOtp);
                      if (val && idx < 3) {
                        const nextBox = document.getElementById(`otp-box-${idx + 1}`);
                        nextBox?.focus();
                      }
                      if (newOtp.length === 4) {
                        handleVerify(newOtp);
                      }
                    }}
                    className="w-12 h-14 text-center font-mono text-2xl font-black rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-blue-600 outline-none transition"
                  />
                ))}
              </div>
            </div>

            {/* Error or attempt warning */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Camera / QR Code Scanner option */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowQrInput(!showQrInput)}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-200 transition"
              >
                <QrCode className="w-4 h-4 text-blue-600" />
                <span>{showQrInput ? 'Hide QR Scanner Input' : 'Scan Customer QR Code'}</span>
              </button>

              {showQrInput && (
                <form onSubmit={handleQrPayloadSubmit} className="mt-3 space-y-2">
                  <input
                    type="text"
                    placeholder="Paste scanned QR payload or code..."
                    value={qrRawPayload}
                    onChange={(e) => setQrRawPayload(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting || !qrRawPayload}
                    className="w-full py-2 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                  >
                    Verify Scanned Payload
                  </button>
                </form>
              )}
            </div>

            {/* Action button */}
            <button
              onClick={() => handleVerify(otp)}
              disabled={isSubmitting || otp.length !== 4}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/30 transition disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>Complete Order & Release Payout</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
