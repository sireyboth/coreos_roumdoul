// Push notifications on a phone. The server sends each alert to Expo's push service, which hands
// it to Firebase (Android) or Apple (iPhone). Here: ask permission, tell the server this phone's
// address, and open the right screen when an alert is tapped.
//
// Needs a real build of the app with an Expo project ID in it. In Expo Go, or before that is set
// up, everything here quietly does nothing and alerts still show inside the app.
import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { clearCache } from '@/hooks/use-load';
import { targetOf } from '@/lib/alerts';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';

const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
const available = !isRunningInExpoGo() && !!projectId;

/** The server sends to this channel (ExpoPushSender); Android hides alerts for a missing one. */
const CHANNEL = 'default';

if (available) {
  // An alert that arrives while the app is open still shows at the top of the screen.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
  });
}

/** What the server puts in a push besides its title (SendMobilePush::message). */
type PushData = { notification_id?: number; type?: string; request_id?: number; employee_id?: number };

/** Registers this phone and handles taps. Shown once, inside the signed-in app. */
export function PushAlerts({ employeeId }: { employeeId: number | undefined }) {
  const t = useT();
  const channelName = t('notifications.title');
  const registered = useRef(false);

  useEffect(() => {
    if (!available) return;
    let busy = false;
    const register = async () => {
      if (busy || registered.current) return;
      busy = true;
      try {
        // Android only asks for permission once a channel exists.
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync(CHANNEL, { name: channelName, importance: AndroidImportance.HIGH });
        }
        let permission = await Notifications.getPermissionsAsync();
        if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
        if (!permission.granted) return;
        const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
        await api.registerDevice(data, Platform.OS === 'ios' ? 'ios' : 'android');
        registered.current = true;
      } catch {
        // Offline, or Google/Apple didn't answer: tried again when the app comes back to the screen.
      } finally {
        busy = false;
      }
    };
    void register();
    // Also catches permission given in the phone's settings.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void register();
    });
    return () => subscription.remove();
  }, [channelName]);

  // The tapped alert, also when the tap started the app.
  const tapped = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!tapped) return;
    // Once only: otherwise the next start would open it again.
    Notifications.clearLastNotificationResponse();
    const { type, notification_id, ...data } = tapped.notification.request.content.data as PushData;
    if (!type) return;
    if (notification_id) {
      clearCache('unread');
      void api.notifications.markAsRead(notification_id).catch(() => undefined);
    }
    router.navigate(targetOf({ type, data }, employeeId)?.href ?? '/notifications');
  }, [tapped, employeeId]);

  return null;
}

/** The person (or the phone) said no to notifications. Checked again on coming back from settings. */
export function usePushBlocked(): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!available) return;
    const check = () =>
      void Notifications.getPermissionsAsync()
        .then((permission) => setBlocked(!permission.granted && !permission.canAskAgain))
        .catch(() => undefined);
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, []);
  return blocked;
}

/** The number on the app's icon. */
export function setBadge(count: number): void {
  if (available) void Notifications.setBadgeCountAsync(count).catch(() => undefined);
}

/** Signed out: the next person must not see the last one's alerts. */
export function forgetPush(signedOutOnServer: boolean): void {
  if (!available) return;
  setBadge(0);
  void Notifications.dismissAllNotificationsAsync().catch(() => undefined);
  // Normally the server forgets this phone with the sign-in. It couldn't be told: stop it here.
  if (!signedOutOnServer) void Notifications.unregisterForNotificationsAsync().catch(() => undefined);
}
