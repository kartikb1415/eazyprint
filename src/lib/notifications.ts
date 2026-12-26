/**
 * Firebase Cloud Messaging (FCM) & Expo Notifications Service for EazyPrint.
 * Configures the Android Notification Channel 'eazyprint_orders_channel'
 * and requests notification permissions across customers and shop owners.
 */

export const NOTIFICATION_CHANNEL_ID = 'eazyprint_orders_channel';

export interface NotificationChannelConfig {
  id: string;
  name: string;
  description: string;
  importance: number; // 5 = Importance.MAX
  vibrationPattern: number[];
  sound: string;
  enableLights: boolean;
  lightColor: string;
  enableVibrate: boolean;
}

export const EAZYPRINT_ORDERS_CHANNEL: NotificationChannelConfig = {
  id: NOTIFICATION_CHANNEL_ID,
  name: 'EazyPrint Order Alerts & Status',
  description: 'High-priority notifications for new print orders, status updates, and ready-for-pickup alerts.',
  importance: 5, // AndroidImportance.MAX
  vibrationPattern: [0, 500, 250, 500],
  sound: 'alarm.wav', // falls back to default if alarm.wav is absent
  enableLights: true,
  lightColor: '#2563eb',
  enableVibrate: true,
};

/**
 * Safely resolves expo-notifications in Expo/React Native environments
 * without causing Web bundler or TypeScript module resolution errors in Next.js.
 */
async function getExpoNotifications(): Promise<any> {
  try {
    if (typeof window !== 'undefined') {
      const win = window as any;
      if (win.Expo?.Notifications) return win.Expo.Notifications;
      if (win.Notifications) return win.Notifications;
    }
    // Dynamic runtime invocation prevents bundler static resolution failure
    const load = new Function('moduleName', 'try { return import(moduleName); } catch (e) { return Promise.resolve(null); }');
    const mod = await load('expo-notifications');
    return mod?.default || mod;
  } catch {
    return null;
  }
}

/**
 * Configure the Android notification channel via expo-notifications if in Expo,
 * or setup browser notification capabilities if on web.
 */
export async function setupNotificationChannel(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    const Notifications = await getExpoNotifications();
    if (Notifications?.setNotificationChannelAsync) {
      await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
        name: EAZYPRINT_ORDERS_CHANNEL.name,
        description: EAZYPRINT_ORDERS_CHANNEL.description,
        importance: Notifications.AndroidImportance?.MAX || 5,
        vibrationPattern: EAZYPRINT_ORDERS_CHANNEL.vibrationPattern,
        sound: EAZYPRINT_ORDERS_CHANNEL.sound,
        enableLights: EAZYPRINT_ORDERS_CHANNEL.enableLights,
        lightColor: EAZYPRINT_ORDERS_CHANNEL.lightColor,
        enableVibrate: EAZYPRINT_ORDERS_CHANNEL.enableVibrate,
      });
      console.log(`[Push] Android Notification Channel '${NOTIFICATION_CHANNEL_ID}' created.`);
    }
  } catch (err) {
    console.warn('setupNotificationChannel error:', err);
  }
}

/**
 * Request notification permission and register FCM/device token.
 * Called:
 * 1. Upon order placement (Customers)
 * 2. After shop onboarding / registration (Shopkeepers)
 */
export async function requestAndRegisterNotifications(
  userId: string,
  role: 'customer' | 'shopkeeper' = 'customer'
): Promise<{ granted: boolean; token?: string }> {
  if (typeof window === 'undefined') {
    return { granted: false };
  }

  try {
    // Ensure the Android channel is prepared first
    await setupNotificationChannel();

    // 1. Check for Expo / React Native environment
    const Notifications = await getExpoNotifications();
    if (Notifications?.requestPermissionsAsync) {
      try {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }

        if (finalStatus === 'granted') {
          let token = '';
          try {
            const devicePushToken = await Notifications.getDevicePushTokenAsync();
            token = devicePushToken.data;
          } catch {
            const expoPushToken = await Notifications.getExpoPushTokenAsync();
            token = expoPushToken.data;
          }

          if (token) {
            await sendTokenToBackend(userId, token, 'android');
            return { granted: true, token };
          }
        }
      } catch (expoErr) {
        console.debug('expo-notifications request permissions error:', expoErr);
      }
    }

    // 2. Web Browser Notification fallback
    if ('Notification' in window) {
      let permission = Notification.permission;
      if (permission === 'default') {
        permission = await Notification.requestPermission();
      }

      if (permission === 'granted') {
        // Register client token for browser push or web notifications
        let storedToken = localStorage.getItem(`fcm_token_${userId}`);
        if (!storedToken) {
          storedToken = `web_token_${userId}_${Math.random().toString(36).substring(2, 12)}`;
          localStorage.setItem(`fcm_token_${userId}`, storedToken);
        }

        await sendTokenToBackend(userId, storedToken, 'web');
        return { granted: true, token: storedToken };
      }
    }

    return { granted: false };
  } catch (err) {
    console.warn('requestAndRegisterNotifications error:', err);
    return { granted: false };
  }
}

/**
 * Sends token to Next.js API route to persist in Supabase `device_tokens` table
 */
async function sendTokenToBackend(userId: string, fcmToken: string, platform: 'android' | 'ios' | 'web') {
  try {
    await fetch('/api/notifications/register-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        fcmToken,
        platform,
      }),
    });
  } catch (err) {
    console.warn('Failed to register device token with backend:', err);
  }
}

/**
 * Check if notifications are currently allowed
 */
export function isNotificationPermissionGranted(): boolean {
  if (typeof window === 'undefined') return false;
  if ('Notification' in window) {
    return Notification.permission === 'granted';
  }
  return false;
}
