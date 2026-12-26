'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/context/AuthContext';
import { ShopsService } from '@/lib/shopsService';
import {
  CreditCard,
  Building2,
  FileCheck2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ArrowRight,
  Info,
} from 'lucide-react';

export default function ShopPayoutsPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [shop, setShop] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form fields
  const [legalName, setLegalName] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [confirmBankAccount, setConfirmBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');

  useEffect(() => {
    async function loadShopPayout() {
      if (!user) return;
      const ownerShop = await ShopsService.getOwnerShop(user.id);
      if (!ownerShop) {
        router.replace('/shop');
        return;
      }
      setShop(ownerShop);

      try {
        const res = await fetch(`/api/shops/payout?shopId=${ownerShop.id}`);
        const data = await res.json();
        if (res.ok && data.payout) {
          if (data.payout.legal_business_name) setLegalName(data.payout.legal_business_name);
          if (data.payout.pan_number) setPanNumber(data.payout.pan_number);
          if (data.payout.bank_account_number) {
            setBankAccount(data.payout.bank_account_number);
            setConfirmBankAccount(data.payout.bank_account_number);
          }
          if (data.payout.bank_ifsc) setIfscCode(data.payout.bank_ifsc);
        }
      } catch (err) {
        console.error('Failed to load payout details:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadShopPayout();
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (bankAccount !== confirmBankAccount) {
      setErrorMessage('Bank account numbers do not match.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch('/api/shops/payout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId: shop.id,
          legal_business_name: legalName,
          pan_number: panNumber,
          bank_account_number: bankAccount,
          bank_ifsc: ifscCode,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save payout KYC details.');

      setSuccessMessage('Payout KYC verified successfully! Razorpay Route linked account activated.');
      setShop((prev: any) => ({
        ...prev,
        kyc_status: 'activated',
        razorpay_account_id: data.payout.razorpay_account_id,
      }));
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating payout details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isActivated = shop?.kyc_status === 'activated';

  if (isLoading) {
    return (
      <MobileShell hideHeader>
        <div className="flex-1 flex items-center justify-center p-8">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      </MobileShell>
    );
  }

  return (
    <MobileShell headerTitle="Bank & Payout Details" showBack onBack={() => router.push('/shop')}>
      <div className="flex-1 flex flex-col bg-slate-50 dark:bg-slate-900 p-4 space-y-4 overflow-y-auto pb-24">
        {/* Status Header */}
        <div className={`p-4 rounded-2xl border flex items-center gap-3 ${
          isActivated
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
        }`}>
          {isActivated ? <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" /> : <AlertCircle className="w-6 h-6 text-amber-600 shrink-0" />}
          <div>
            <h3 className="font-bold text-xs uppercase tracking-wider">
              {isActivated ? 'Payout KYC Activated' : 'Action Required: Complete Payout KYC'}
            </h3>
            <p className="text-[11px] opacity-90 mt-0.5">
              {isActivated
                ? 'Your Razorpay Route Linked Account is active. Customer payments (95%) will transfer directly to your bank account.'
                : 'Shops cannot receive live orders until payout details are verified.'}
            </p>
          </div>
        </div>

        {/* Notices */}
        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* KYC Form */}
        <form onSubmit={handleSubmit} className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 space-y-3 shadow-sm">
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
              Legal Business / Account Holder Name
            </label>
            <input
              type="text"
              required
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="e.g. Suresh Kumar Xerox & Digital Lab"
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
              Business / Proprietor PAN
            </label>
            <input
              type="text"
              required
              maxLength={10}
              value={panNumber}
              onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
              placeholder="e.g. ABCDE1234F"
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
              Bank Account Number
            </label>
            <input
              type="password"
              required
              value={bankAccount}
              onChange={(e) => setBankAccount(e.target.value)}
              placeholder="Enter Account Number"
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
              Confirm Bank Account Number
            </label>
            <input
              type="text"
              required
              value={confirmBankAccount}
              onChange={(e) => setConfirmBankAccount(e.target.value)}
              placeholder="Re-enter Account Number"
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
              Bank IFSC Code
            </label>
            <input
              type="text"
              required
              maxLength={11}
              value={ifscCode}
              onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
              placeholder="e.g. HDFC0001234"
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying with Razorpay Route...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isActivated ? 'Update Payout Details' : 'Save & Activate Payouts'}</span>
                </>
              )}
            </button>
          </div>
        </form>

        <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 space-y-1">
          <p className="font-bold flex items-center gap-1 text-slate-700 dark:text-slate-300">
            <Info className="w-3.5 h-3.5 text-blue-500" />
            <span>Marketplace Split Mechanics:</span>
          </p>
          <p>
            Customer payments are deposited into an on-hold escrow. As soon as you mark an order <strong>Completed</strong>, your 95% share is released to your linked bank account.
          </p>
        </div>
      </div>
    </MobileShell>
  );
}
