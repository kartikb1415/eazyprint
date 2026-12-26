'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MobileShell } from '@/components/layout/MobileShell';
import { RoleCard } from '@/components/auth/RoleCard';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/lib/types';
import { ArrowRight, Loader2, AlertCircle } from 'lucide-react';

export default function RoleSelectionPage() {
  const router = useRouter();
  const { profile, updateRole } = useAuth();

  const [selectedRole, setSelectedRole] = useState<UserRole>(profile?.role || 'customer');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleContinue = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await updateRole(selectedRole);
      // Next step: setup profile name & details
      router.push('/auth/profile');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to update role. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <MobileShell headerTitle="Select Your Role">
      <div className="flex-1 flex flex-col justify-between p-6">
        <div>
          {/* Header */}
          <div className="mb-5">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              How will you use EazyPrint?
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Choose the role that fits your needs. You can easily manage this in settings later.
            </p>
          </div>

          {/* Cards */}
          <div className="space-y-4">
            {/* Card 1: Customer */}
            <RoleCard
              role="customer"
              selected={selectedRole === 'customer'}
              onSelect={setSelectedRole}
              tagline="For Students & Individuals"
              title="I need printing"
              description="Find nearby Xerox shops, upload documents from home or college, and pick up without waiting."
              bullets={[
                'Search Xerox shops within 1 km',
                'Upload PDFs, photos & xerox orders',
                'Track live print status in real-time',
              ]}
            />

            {/* Card 2: Shop Owner */}
            <RoleCard
              role="shop_owner"
              selected={selectedRole === 'shop_owner'}
              onSelect={setSelectedRole}
              tagline="For Xerox & Printing Stores"
              title="I own a print shop"
              description="Receive incoming print jobs online, organize queues, automate payments, and grow your local customer base."
              bullets={[
                'Instant audio alert on new print order',
                'Download ready-to-print customer files',
                'Fast digital UPI payment settlement',
              ]}
            />
          </div>

          {errorMessage && (
            <div className="mt-4 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Continue CTA */}
        <div className="pt-6">
          <button
            type="button"
            onClick={handleContinue}
            disabled={isSubmitting}
            className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:cursor-not-allowed text-white font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Saving Role...</span>
              </>
            ) : (
              <>
                <span>Continue as {selectedRole === 'customer' ? 'Customer' : 'Shop Owner'}</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
