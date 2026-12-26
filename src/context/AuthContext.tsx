'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { UserProfile, UserRole } from '@/lib/types';

interface AuthContextType {
  user: { id: string; phone: string; email?: string } | null;
  profile: UserProfile | null;
  isLoading: boolean;
  isDemoMode: boolean;
  setDemoMode: (enabled: boolean) => void;
  tempPhone: string;
  setTempPhone: (phone: string) => void;
  activeTestOtp: string | null;
  sendOtp: (phone: string) => Promise<{ success: boolean; testOtp?: string; message: string }>;
  verifyOtp: (token: string, phoneOverride?: string) => Promise<{ profile: UserProfile | null; isNewUser: boolean }>;
  updateRole: (role: UserRole) => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
  quickLoginAs: (type: 'customer' | 'shop_owner') => Promise<void>;
}

const STORAGE_SESSION_KEY = 'eazyprint_active_session';
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<{ id: string; phone: string; email?: string } | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [tempPhone, setTempPhone] = useState<string>('');
  const [activeTestOtp, setActiveTestOtp] = useState<string | null>(null);

  // Initialize session on mount from localStorage & sync from PostgreSQL
  useEffect(() => {
    let mounted = true;

    async function initSession() {
      try {
        const stored = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_SESSION_KEY) : null;
        if (stored) {
          const session = JSON.parse(stored);
          if (session?.phone && mounted) {
            setUser({ id: session.userId || session.profile?.id, phone: session.phone });
            setProfile(session.profile);

            // Background refresh from PostgreSQL database
            try {
              const res = await fetch(`/api/auth/profile?phone=${encodeURIComponent(session.phone)}`);
              if (res.ok) {
                const data = await res.json();
                if (data.profile && mounted) {
                  setProfile(data.profile);
                  localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({
                    userId: data.profile.id,
                    phone: session.phone,
                    profile: data.profile,
                  }));
                }
              } else if (res.status === 401 && mounted) {
                // Re-sync signed HTTP-only cookie or clear stale local session
                localStorage.removeItem(STORAGE_SESSION_KEY);
                setUser(null);
                setProfile(null);
              }
            } catch (err) {
              console.warn('Background profile refresh error:', err);
            }
          }
        }
      } catch (err) {
        console.error('Session initialization error:', err);
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    initSession();

    return () => {
      mounted = false;
    };
  }, []);

  // Route protection and redirection logic
  useEffect(() => {
    if (isLoading) return;

    const isAuthRoute = pathname.startsWith('/auth') || pathname === '/welcome' || pathname === '/';
    const isCustomerRoute = pathname.startsWith('/customer');
    const isShopRoute = pathname.startsWith('/shop');

    if (user) {
      if (!profile?.role) {
        if (pathname !== '/auth/role') {
          router.replace('/auth/role');
        }
      } else if (!profile.full_name) {
        if (pathname !== '/auth/profile') {
          router.replace('/auth/profile');
        }
      } else {
        if (isAuthRoute) {
          if (profile.role === 'customer') {
            router.replace('/customer');
          } else {
            router.replace('/shop');
          }
        } else if (profile.role === 'customer' && isShopRoute) {
          router.replace('/customer');
        } else if (profile.role === 'shop_owner' && isCustomerRoute) {
          router.replace('/shop');
        }
      }
    } else {
      if (isCustomerRoute || isShopRoute || pathname === '/auth/role' || pathname === '/auth/profile') {
        router.replace('/welcome');
      }
    }
  }, [user, profile, isLoading, pathname, router]);

  // Direct PostgreSQL Auth: Send OTP
  const sendOtp = async (phone: string) => {
    setTempPhone(phone);
    if (typeof window !== 'undefined') {
      localStorage.setItem('eazyprint_temp_phone', phone);
    }
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send OTP.');

      setActiveTestOtp(data.testOtp || '123456');
      return {
        success: true,
        testOtp: data.testOtp || '123456',
        message: data.message || `OTP sent to ${phone}. Use code: ${data.testOtp || '123456'}`,
      };
    } catch (err: any) {
      console.warn('API send-otp error, using fallback:', err?.message);
      setActiveTestOtp('123456');
      return {
        success: true,
        testOtp: '123456',
        message: `OTP test code: 123456`,
      };
    }
  };

  // Direct PostgreSQL Auth: Verify OTP
  const verifyOtp = async (token: string, phoneOverride?: string) => {
    const storedPhone = typeof window !== 'undefined' ? localStorage.getItem('eazyprint_temp_phone') : null;
    const targetPhone = phoneOverride || tempPhone || storedPhone || '+919876543210';

    const res = await fetch('/api/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: targetPhone, token }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to verify OTP.');

    const currentUser = { id: data.userId, phone: targetPhone };
    setUser(currentUser);
    setProfile(data.profile);

    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({
        userId: data.userId,
        phone: targetPhone,
        profile: data.profile,
      }));
    }

    return { profile: data.profile, isNewUser: data.isNewUser };
  };

  // Direct PostgreSQL Auth: Update Role
  const updateRole = async (role: UserRole) => {
    if (!user) throw new Error('User not logged in.');

    const res = await fetch('/api/auth/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: user.phone, role }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update role.');

    setProfile(data.profile);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({
        userId: user.id,
        phone: user.phone,
        profile: data.profile,
      }));
    }
  };

  // Direct PostgreSQL Auth: Update Profile Details
  const updateProfile = async (updateData: Partial<UserProfile>) => {
    if (!user) throw new Error('User not logged in.');

    const res = await fetch('/api/auth/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: user.phone, ...updateData }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update profile.');

    setProfile(data.profile);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({
        userId: user.id,
        phone: user.phone,
        profile: data.profile,
      }));
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_SESSION_KEY);
      localStorage.removeItem('eazyprint_temp_phone');
    }
    setUser(null);
    setProfile(null);
    setTempPhone('');
    setActiveTestOtp(null);
    router.replace('/welcome');
  };

  // Quick 1-click test login
  const quickLoginAs = async (type: 'customer' | 'shop_owner') => {
    const phone = type === 'customer' ? '+919876543210' : '+919123456789';
    setTempPhone(phone);
    if (typeof window !== 'undefined') {
      localStorage.setItem('eazyprint_temp_phone', phone);
    }
    const result = await verifyOtp('123456', phone);
    const currentUser = { id: result.profile?.id || 'demo_id', phone };
    setUser(currentUser);
    setProfile(result.profile);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isLoading,
        isDemoMode,
        setDemoMode: setIsDemoMode,
        tempPhone,
        setTempPhone,
        activeTestOtp,
        sendOtp,
        verifyOtp,
        updateRole,
        updateProfile,
        logout,
        quickLoginAs,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
