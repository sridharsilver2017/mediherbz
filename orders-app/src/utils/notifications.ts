import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { Order } from '../types';

let channelCreated = false;

const ensureAndroidChannel = async () => {
  if (!Capacitor.isNativePlatform() || channelCreated) return;
  try {
    await LocalNotifications.createChannel({
      id: 'orders_channel',
      name: 'Order Alerts',
      description: 'Instant notification when customer places a new order',
      importance: 5, // High importance (heads-up notification + sound + vibration)
      visibility: 1,
      vibration: true,
    });
    channelCreated = true;
  } catch (e) {
    console.warn('Error creating android notification channel:', e);
  }
};

/**
 * High-quality pleasant store chime using the Web Audio API.
 * Synthesizes a melodic 3-tone chime (D5 -> A5 -> D6) with zero external assets needed.
 */
export const playOrderChime = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    // Notes: D5 (587.33Hz), A5 (880.00Hz), D6 (1174.66Hz)
    const notes = [587.33, 880.0, 1174.66];
    const now = ctx.currentTime;

    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + index * 0.12);

      gain.gain.setValueAtTime(0, now + index * 0.12);
      gain.gain.linearRampToValueAtTime(0.28, now + index * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + index * 0.12 + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + index * 0.12);
      osc.stop(now + index * 0.12 + 0.65);
    });
  } catch (err) {
    console.warn('Web Audio chime could not play:', err);
  }
};

const WP_API_URL = 'https://dev-medinerbz.pantheonsite.io/wp-json/mediherbz/v1';

const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export const registerNotificationWorker = async () => {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return;
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js');
  } catch (err) {
    console.warn('Service worker registration failed:', err);
  }
};

/**
 * Subscribe this browser/PWA to background VAPID Web Push notifications
 * so alerts arrive even when the app/browser is completely closed.
 */
export const subscribeToWebPush = async (adminToken?: string): Promise<boolean> => {
  if (typeof window === 'undefined' || Capacitor.isNativePlatform()) return false;
  if (!adminToken) return false;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    await registerNotificationWorker();
    const reg = await navigator.serviceWorker.ready;

    const keyRes = await fetch(`${WP_API_URL}/push/vapid-public-key`);
    if (!keyRes.ok) return false;
    const keyData = await keyRes.json();
    if (!keyData?.public_key) return false;

    const applicationServerKey = urlBase64ToUint8Array(keyData.public_key);
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
      });
    }

    const subRes = await fetch(`${WP_API_URL}/push/subscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(subscription.toJSON()),
    });

    return subRes.ok;
  } catch (err) {
    console.warn('Web Push subscription error:', err);
    return false;
  }
};

let nativePushRegistered = false;

/**
 * Register Android native device for Firebase Cloud Messaging (FCM)
 * so push notifications arrive even when the APK is completely closed/killed.
 */
export const registerNativePush = async (
  adminToken?: string,
  onOrderEvent?: () => void
): Promise<boolean> => {
  if (!Capacitor.isNativePlatform() || !adminToken) return false;

  try {
    await ensureAndroidChannel();
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== 'granted') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return false;

    if (!nativePushRegistered) {
      nativePushRegistered = true;

      await PushNotifications.addListener('registration', async (token) => {
        try {
          await fetch(`${WP_API_URL}/push/fcm-subscribe`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
            },
            body: JSON.stringify({ token: token.value }),
          });
        } catch (err) {
          console.warn('Failed to sync FCM token:', err);
        }
      });

      await PushNotifications.addListener('pushNotificationReceived', () => {
        playOrderChime();
        onOrderEvent?.();
      });

      await PushNotifications.addListener('pushNotificationActionPerformed', () => {
        onOrderEvent?.();
      });
    }

    await PushNotifications.register();
    return true;
  } catch (err) {
    console.warn('Native FCM registration error:', err);
    return false;
  }
};

const showWebNotification = async (
  title: string,
  options: NotificationOptions,
  onClick?: () => void
) => {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  // Prefer Service Worker showNotification (works on Android Chrome & PWA too)
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options);
        return;
      }
    } catch {
      // Fall through to standard Notification constructor
    }
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      if (onClick) onClick();
      notification.close();
    };
  } catch (err) {
    console.warn('Could not trigger Notification API:', err);
  }
};

/**
 * Check if the browser or native app supports notifications and what current status is.
 */
export const getNotificationPermission = (): boolean => {
  if (typeof window === 'undefined') return false;

  if (Capacitor.isNativePlatform()) {
    return localStorage.getItem('mediherbz_notifications_enabled') === 'true';
  }

  if ('Notification' in window) {
    return Notification.permission === 'granted';
  }

  return false;
};

/**
 * Request system notification permissions from user (supports Android native & Web).
 */
export const requestNotificationPermission = async (): Promise<boolean> => {
  // 1. Native Android App via Capacitor LocalNotifications
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidChannel();
      const res = await LocalNotifications.requestPermissions();
      if (res.display === 'granted') {
        localStorage.setItem('mediherbz_notifications_enabled', 'true');
        playOrderChime();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: Math.floor(Math.random() * 100000) + 1,
              title: '🌿 Mediherbz Order Alerts Active',
              body: 'You will receive instant native notifications and chimes for incoming orders.',
              channelId: 'orders_channel',
              schedule: { at: new Date(Date.now() + 300) },
            },
          ],
        });
        return true;
      }
      alert('Notification permission was not granted. Please enable notifications in your phone Settings -> Apps -> Mediherbz Orders.');
      return false;
    } catch (err) {
      console.error('Failed to request native notification permission:', err);
      return false;
    }
  }

  // 2. Desktop & Mobile Web Browser
  if (typeof window === 'undefined' || !('Notification' in window)) {
    alert('This browser does not support desktop/push notifications.');
    return false;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      localStorage.setItem('mediherbz_notifications_enabled', 'true');
      playOrderChime();
      await showWebNotification('🌿 Mediherbz Order Alerts Enabled', {
        body: 'You will receive instant chimes and push alerts for new customer bookings.',
        icon: 'https://dev-medinerbz.pantheonsite.io/wp-content/uploads/2026/11/cropped-favicon-32x32.png',
      });
      return true;
    }
  } catch (err) {
    console.error('Failed to request notification permission:', err);
  }
  return false;
};

/**
 * Display native OS push notification for a new incoming order.
 */
export const showOrderPushNotification = async (order: Order, onClick?: (order: Order) => void) => {
  // Always play the store audio chime
  playOrderChime();

  // 1. Native Android Notification
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidChannel();
      const paymentTag = order.payment_method === 'cod' ? 'Cash on Delivery' : 'Prepaid Online';
      const notificationId = (Number(order.id) % 2147483647) || Math.floor(Math.random() * 100000) + 1;

      await LocalNotifications.schedule({
        notifications: [
          {
            id: notificationId,
            title: `🔔 New Order: #${order.order_number || order.id}`,
            body: `${order.customer.name} ordered for ₹${order.total.toLocaleString('en-IN')} (${paymentTag}). Tap to dispatch!`,
            channelId: 'orders_channel',
            schedule: { at: new Date(Date.now() + 100) },
            extra: { orderId: order.id },
          },
        ],
      });
    } catch (err) {
      console.warn('Native notification error:', err);
    }
    return;
  }

  // 2. Web Browser & PWA Fallback
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    const paymentTag = order.payment_method === 'cod' ? 'Cash on Delivery' : 'Prepaid Online';
    await showWebNotification(
      `🔔 New Order: #${order.order_number || order.id}`,
      {
        body: `${order.customer.name} ordered for ₹${order.total.toLocaleString('en-IN')} (${paymentTag}). Tap to dispatch!`,
        icon: 'https://dev-medinerbz.pantheonsite.io/wp-content/uploads/2026/11/cropped-favicon-32x32.png',
        tag: `order-${order.id}`,
      },
      () => {
        if (onClick) onClick(order);
      }
    );
  }
};
