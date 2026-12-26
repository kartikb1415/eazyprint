'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { Order, NotificationItem } from '@/lib/types';
import { startNewOrderAlarm, playChimeSuccess, playAlertFailure } from '@/lib/audioAlert';

export type RealtimeStatus = 'connected' | 'reconnecting' | 'fallback_polling';

/**
 * Hook for Shopkeeper Live Realtime Orders & Alerts
 */
export function useShopRealtimeOrders(
  shopId: string | null | undefined,
  onRefreshOrders?: () => void
) {
  const [status, setStatus] = useState<RealtimeStatus>('reconnecting');
  const [newOrderAlert, setNewOrderAlert] = useState<Order | null>(null);
  const lastProcessedRef = useRef<Map<string, string>>(new Map());
  const heartbeatIntervalRef = useRef<any>(null);
  const fallbackPollRef = useRef<any>(null);

  // Send periodic heartbeat to keep shop active & online in database
  useEffect(() => {
    if (!shopId) return;

    const sendHeartbeat = async () => {
      try {
        await fetch('/api/shops/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shopId }),
        });
      } catch (err) {
        console.warn('Heartbeat error:', err);
      }
    };

    sendHeartbeat();
    heartbeatIntervalRef.current = setInterval(sendHeartbeat, 3 * 60 * 1000); // every 3m

    return () => {
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
    };
  }, [shopId]);

  // Realtime subscription + Fallback Polling (30s)
  useEffect(() => {
    if (!shopId) return;

    let channel: any = null;

    if (isSupabaseConfigured && supabase) {
      try {
        channel = supabase
          .channel(`shop-orders-${shopId}-${Date.now()}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'orders',
              filter: `shop_id=eq.${shopId}`,
            },
            (payload: any) => {
              const updatedOrder = payload.new as Order;
              if (!updatedOrder) return;

              // Deduplication check
              const prevStatus = lastProcessedRef.current.get(updatedOrder.id);
              if (prevStatus === `${updatedOrder.status}-${updatedOrder.updated_at}`) {
                return;
              }
              lastProcessedRef.current.set(
                updatedOrder.id,
                `${updatedOrder.status}-${updatedOrder.updated_at}`
              );

              // Trigger full-screen alert & loud siren for new paid orders
              if (updatedOrder.status === 'paid' && prevStatus !== 'paid') {
                setNewOrderAlert(updatedOrder);
                startNewOrderAlarm();
              }

              if (onRefreshOrders) {
                onRefreshOrders();
              }
            }
          )
          .subscribe((subscriptionStatus: string) => {
            if (subscriptionStatus === 'SUBSCRIBED') {
              setStatus('connected');
            } else if (subscriptionStatus === 'CLOSED' || subscriptionStatus === 'CHANNEL_ERROR') {
              setStatus('reconnecting');
            }
          });
      } catch (err) {
        console.warn('Supabase Realtime subscription error:', err);
        setStatus('fallback_polling');
      }
    } else {
      setStatus('fallback_polling');
    }

    // 30s fallback polling guarantee
    fallbackPollRef.current = setInterval(() => {
      if (onRefreshOrders) {
        onRefreshOrders();
      }
    }, 30000);

    return () => {
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
      if (fallbackPollRef.current) {
        clearInterval(fallbackPollRef.current);
      }
    };
  }, [shopId, onRefreshOrders]);

  const dismissNewOrderAlert = useCallback(() => {
    setNewOrderAlert(null);
  }, []);

  return {
    status,
    newOrderAlert,
    dismissNewOrderAlert,
  };
}

/**
 * Hook for Customer Live Realtime Order Tracking
 */
export function useCustomerRealtimeOrders(
  customerId: string | null | undefined,
  onRefreshOrders?: () => void
) {
  const [status, setStatus] = useState<RealtimeStatus>('connected');
  const lastProcessedRef = useRef<Map<string, string>>(new Map());
  const fallbackPollRef = useRef<any>(null);

  useEffect(() => {
    if (!customerId) return;

    let channel: any = null;

    if (isSupabaseConfigured && supabase) {
      try {
        channel = supabase
          .channel(`customer-orders-${customerId}-${Date.now()}`)
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'orders',
              filter: `customer_id=eq.${customerId}`,
            },
            (payload: any) => {
              const updatedOrder = payload.new as Order;
              if (!updatedOrder) return;

              const prevStatus = lastProcessedRef.current.get(updatedOrder.id);
              if (prevStatus === updatedOrder.status) return;
              lastProcessedRef.current.set(updatedOrder.id, updatedOrder.status);

              // Audio chime based on milestone
              if (updatedOrder.status === 'accepted' || updatedOrder.status === 'ready' || updatedOrder.status === 'completed') {
                playChimeSuccess();
              } else if (updatedOrder.status === 'rejected') {
                playAlertFailure();
              }

              if (onRefreshOrders) {
                onRefreshOrders();
              }
            }
          )
          .subscribe((subStatus: string) => {
            if (subStatus === 'SUBSCRIBED') {
              setStatus('connected');
            } else if (subStatus === 'CLOSED' || subStatus === 'CHANNEL_ERROR') {
              setStatus('reconnecting');
            }
          });
      } catch (err) {
        console.warn('Realtime subscription error:', err);
        setStatus('fallback_polling');
      }
    } else {
      setStatus('fallback_polling');
    }

    // 30s Polling fallback
    fallbackPollRef.current = setInterval(() => {
      if (onRefreshOrders) {
        onRefreshOrders();
      }
    }, 30000);

    return () => {
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
      if (fallbackPollRef.current) {
        clearInterval(fallbackPollRef.current);
      }
    };
  }, [customerId, onRefreshOrders]);

  return { status };
}

/**
 * Hook for In-App Live Notifications & Unread Badge
 */
export function useRealtimeNotifications(userId: string | null | undefined) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchNotifs = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch(`/api/notifications?userId=${encodeURIComponent(userId)}`);
      const data = await res.json();
      if (res.ok && data.notifications) {
        setNotifications(data.notifications);
        setUnreadCount(data.unread_count || 0);
      }
    } catch (err) {
      console.warn('Fetch notifications error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchNotifs();

    if (!userId) return;

    let channel: any = null;
    if (isSupabaseConfigured && supabase) {
      try {
        channel = supabase
          .channel(`user-notifs-${userId}-${Date.now()}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'notifications',
              filter: `user_id=eq.${userId}`,
            },
            (payload: any) => {
              const newNotif = payload.new as NotificationItem;
              if (newNotif) {
                setNotifications((prev) => [newNotif, ...prev]);
                setUnreadCount((prev) => prev + 1);
                playChimeSuccess();
              }
            }
          )
          .subscribe();
      } catch (err) {
        console.warn('Notification realtime error:', err);
      }
    }

    const interval = setInterval(fetchNotifs, 45000); // 45s fallback

    return () => {
      if (channel && supabase) supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [userId, fetchNotifs]);

  const markAllAsRead = async () => {
    if (!userId) return;
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, markAllRead: true }),
      });
      setUnreadCount(0);
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, read_at: new Date().toISOString() }))
      );
    } catch (err) {
      console.warn('Mark all read error:', err);
    }
  };

  return {
    notifications,
    unreadCount,
    isLoading,
    refreshNotifications: fetchNotifs,
    markAllAsRead,
  };
}
