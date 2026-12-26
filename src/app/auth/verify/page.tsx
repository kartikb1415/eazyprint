'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { OtpInput } from '@/components/ui/OtpInput';
import { useAuth } from '@/context/AuthContext';
import { ArrowRight, Loader2, AlertCircle, RefreshCw, CheckCircle2, Sparkles, Pencil } from 'lucide-react';

export default function VerifyOtpPage() {
  const router = useRouter();
  const { tempPhone, verifyOtp, sendOtp, activeTestOtp } = useAuth();

  const [otp, setOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(30);
  const [isResending, setIsResending] = useState(false);
  const [hasErrorShake, setHasErrorShake] = useState(false);

  // If no tempPhone, redirect back to login
  useEffect(() => {
    if (!tempPhone) {
      router.replace('/auth/login');
    }
  }, [tempPhone, router]);

  // Resend 30-second countdown timer
  useEffect(() => {
    if (resendTimer <= 0) return;
    const interval = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleVerify = async (otpCodeToVerify?: string) => {
    const code = otpCodeToVerify || otp;
    if (code.length !== 6) {
      setErrorMessage('Please enter all 6 digits of your OTP.');
      setHasErrorShake(true);
      setTimeout(() => setHasErrorShake(false), 500);
      return;
    }

    setErrorMessage(null);
    setIsVerifying(true);

    try {
      const result = await verifyOtp(code);

      // Successfully verified
      if (result.isNewUser || !result.profile?.role) {
        router.replace('/auth/role');
      } else if (!result.profile?.full_name) {
        router.replace('/auth/profile');
      } else if (result.profile.role === 'customer') {
        router.replace('/customer');
      } else {
        router.replace('/shop');
      }
    } catch (err: any) {
      const msg = err?.message || 'Incorrect verification code. Please check and try again.';
      setErrorMessage(msg);
      setHasErrorShake(true);
      setTimeout(() => setHasErrorShake(false), 500);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || isResending) return;
    setIsResending(true);
    setErrorMessage(null);
    setSuccessNotice(null);

    try {
      await sendOtp(tempPhone);
      setResendTimer(30);
      setSuccessNotice('A new OTP has been sent to your mobile.');
      setOtp('');
      setTimeout(() => setSuccessNotice(null), 4000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to resend OTP. Please wait a moment.');
    } finally {
      setIsResending(false);
    }
  };

  const handleAutoFillTest = () => {
    const testCode = activeTestOtp || '123456';
    setOtp(testCode);
    setErrorMessage(null);
  };

  // Masked or formatted phone display
  const formattedDisplay = tempPhone ? tempPhone.replace(/(\+91)(\d{5})(\d{5})/, '$1 $2 $3') : '';

  return (
    <MobileShell
      headerTitle="Verify OTP"
      showBack
      onBack={() => router.push('/auth/login')}
    >
      <div className="flex-1 flex flex-col justify-between p-6">
        <div>
          {/* Header instructions */}
          <div className="mb-4">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Verify your code
            </h2>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className="text-sm text-slate-500 dark:text-slate-400">
                Code sent to <span className="font-semibold text-slate-900 dark:text-slate-200">{formattedDisplay}</span>
              </span>
              <button
                type="button"
                onClick={() => router.push('/auth/login')}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <Pencil className="w-3 h-3" /> Edit
              </button>
            </div>
          </div>

          {/* Test OTP Helper Chip */}
          <div className="my-3 p-3 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-blue-900 dark:text-blue-200">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                Testing Code: <strong className="font-mono text-sm tracking-wider">123456</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={handleAutoFillTest}
              className="text-xs font-bold bg-blue-600 text-white px-2.5 py-1 rounded-lg hover:bg-blue-700 active:scale-95 transition"
            >
              Fill Code
            </button>
          </div>

          {/* 6-digit OTP Input */}
          <OtpInput
            value={otp}
            onChange={(val) => {
              setOtp(val);
              if (errorMessage) setErrorMessage(null);
              // Auto submit once 6 digits are typed
              if (val.length === 6) {
                handleVerify(val);
              }
            }}
            disabled={isVerifying}
            hasError={hasErrorShake}
          />

          {/* Error Message banner */}
          {errorMessage && (
            <div className="my-2 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium">{errorMessage}</div>
            </div>
          )}

          {/* Success notice */}
          {successNotice && (
            <div className="my-2 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span className="font-medium">{successNotice}</span>
            </div>
          )}

          {/* 30-Second Resend Timer */}
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
            <span>Didn&apos;t receive the code?</span>
            {resendTimer > 0 ? (
              <span className="font-medium text-slate-600 dark:text-slate-300 font-mono">
                Resend in {resendTimer}s
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={isResending}
                className="font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                <span>Resend OTP</span>
              </button>
            )}
          </div>
        </div>

        {/* Verification CTA Button */}
        <div className="pt-6">
          <button
            type="button"
            onClick={() => handleVerify()}
            disabled={otp.length !== 6 || isVerifying}
            className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 disabled:cursor-not-allowed text-white font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {isVerifying ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Verifying OTP...</span>
              </>
            ) : (
              <>
                <span>Verify & Continue</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
