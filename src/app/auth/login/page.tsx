'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { PhoneInput } from '@/components/auth/PhoneInput';
import { useAuth } from '@/context/AuthContext';
import { ArrowRight, Loader2, AlertCircle, Sparkles, Shield } from 'lucide-react';

export default function PhoneLoginPage() {
  const router = useRouter();
  const { sendOtp, isDemoMode } = useAuth();

  const [phoneNumber, setPhoneNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isValidNumber = phoneNumber.length === 10 && /^[6-9]\d{9}$/.test(phoneNumber);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidNumber) {
      setErrorMessage('Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const fullPhone = `+91${phoneNumber}`;
      const res = await sendOtp(fullPhone);

      if (res.success) {
        router.push('/auth/verify');
      } else {
        setErrorMessage(res.message || 'Unable to send OTP. Please try again.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Network error occurred. Please check your connection.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickFill = (testNum: string) => {
    setPhoneNumber(testNum);
    setErrorMessage(null);
  };

  return (
    <MobileShell
      headerTitle="Phone Login"
      showBack
      onBack={() => router.push('/welcome')}
    >
      <div className="flex-1 flex flex-col justify-between p-6">
        <div>
          {/* Header instructions */}
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Enter your mobile
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              We will send a 6-digit OTP code to verify your account.
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSendOtp} className="space-y-4">
            <PhoneInput
              value={phoneNumber}
              onChange={(val) => {
                setPhoneNumber(val);
                if (errorMessage) setErrorMessage(null);
              }}
              disabled={isSubmitting}
            />

            {/* Error banner */}
            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div className="flex-1 font-medium">{errorMessage}</div>
              </div>
            )}

            {/* Test number helper shortcuts */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Quick Test Numbers:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleQuickFill('9876543210')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-100/70 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 hover:bg-blue-200 transition"
                >
                  98765 43210 (Customer)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('9123456789')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-100/70 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-200 transition"
                >
                  91234 56789 (Shop Owner)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('9988776655')}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-100/70 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200 transition"
                >
                  99887 76655 (New User)
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Bottom CTA */}
        <div className="pt-4 space-y-3">
          <button
            type="button"
            onClick={handleSendOtp}
            disabled={!isValidNumber || isSubmitting}
            className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 disabled:cursor-not-allowed text-white font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Sending OTP...</span>
              </>
            ) : (
              <>
                <span>Send OTP</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>

          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center flex items-center justify-center gap-1">
            <Shield className="w-3.5 h-3.5 text-slate-400" />
            <span>Standard SMS charges may apply. We respect your privacy.</span>
          </p>
        </div>
      </div>
    </MobileShell>
  );
}
