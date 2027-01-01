// Scan in / scan out. The employee points the camera at the company's QR code at the workplace;
// the phone sends it with its GPS position (same flow as the web app's /dashboard/scan):
// POST /attendance/scan { qr_token, latitude, longitude }. The server decides whether it is an
// IN or an OUT from the person's schedule, checks the distance, and answers in the app's language.
//
// Sites without a QR code can be scanned by GPS alone ("Use GPS instead").
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Camera, Check, Clock3, MapPin, Navigation, RotateCcw, X, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { clearCache } from '@/hooks/use-load';
import { useNow } from '@/hooks/use-now';
import { goBack } from '@/lib/nav';
import { api, ApiError, type ScanInput, type ScanResult } from '@/lib/api';
import { CAMERA_BG } from '@/lib/brand';
import { useLang, useT } from '@/lib/i18n';
import { clock, longDate, todayYmd } from '@/lib/time';

type State = { kind: 'scanning' } | { kind: 'sending' } | { kind: 'done'; result: ScanResult } | { kind: 'error'; message: string; code?: string };
type Coords = { latitude: number; longitude: number };
type Gps = { status: 'finding' } | { status: 'found'; coords: Coords } | { status: 'off' };

const FRAME = 260;
// The scanner is always dark (like the phone's own camera): white text and controls, a soft
// indigo for the moving scan line, and the usual green / amber / red for results.
const LIGHT = '#FFFFFF';
const SCAN_ACCENT = '#A5B4FC';
const GREEN = '#34D399';
const AMBER = '#FBBF24';
const RED = '#F87171';
// Big clock numbers. Set by hand: Tailwind's text-6xl also sets `line-height: 1`, which React
// Native reads as 1 pixel and squashes the text.
const BIG_NUMBER = { fontSize: 64, lineHeight: 72, letterSpacing: -1 } as const;
const isWeb = Platform.OS === 'web';

export default function Scan() {
  const t = useT();
  // Home passes what is due next, e.g. /scan?type=in&expected=08:30
  const params = useLocalSearchParams<{ type?: string; expected?: string }>();
  const type = params.type === 'out' ? 'out' : params.type === 'in' ? 'in' : null;
  const [state, setState] = useState<State>({ kind: 'scanning' });
  const { gps, turnOn } = useGps();
  // The camera reports the same code many times a second: only the first one counts.
  const busy = useRef(false);

  const send = useCallback(
    async (qrToken?: string) => {
      if (busy.current) return;
      busy.current = true;
      setState({ kind: 'sending' });
      const data: ScanInput = { ...(qrToken ? { qr_token: qrToken } : {}), ...(gps.status === 'found' ? gps.coords : {}) };
      try {
        const result = await withLocationRetry(data);
        clearCache('today');
        clearCache('calendar');
        feel('success');
        setState({ kind: 'done', result });
      } catch (err) {
        feel('error');
        setState(err instanceof ApiError ? { kind: 'error', message: err.message, code: err.code } : { kind: 'error', message: t('common.somethingWrong') });
      }
    },
    [gps, t],
  );

  const retry = () => {
    busy.current = false;
    setState({ kind: 'scanning' });
  };

  const title = type === 'in' ? t('scan.checkIn') : type === 'out' ? t('scan.checkOut') : t('scan.scan');

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: CAMERA_BG }}>
      <StatusBar style="light" />

      <View className="flex-row items-center justify-between px-5 pt-2">
        <RoundButton icon={X} label={t('scan.close')} onPress={() => goBack()} />
        <Text className="text-base font-semibold" style={{ color: LIGHT }}>
          {title}
        </Text>
        {/* Same width as the close button, so the title stays centred. */}
        <View className="size-11" />
      </View>

      {state.kind === 'done' ? (
        <Success result={state.result} />
      ) : state.kind === 'error' ? (
        <Failure
          message={state.message}
          onRetry={retry}
          // The site needs a location and the phone sent none: offer to turn it on, then scan again.
          onTurnOnLocation={
            state.code === 'location_required'
              ? () => {
                  void turnOn();
                  retry();
                }
              : undefined
          }
        />
      ) : (
        <Scanner
          type={type}
          expected={params.expected}
          sending={state.kind === 'sending'}
          gps={gps}
          onCode={send}
          onGps={() => void send()}
          onTurnOnLocation={() => void turnOn()}
        />
      )}
    </SafeAreaView>
  );
}

function Scanner({
  type,
  expected,
  sending,
  gps,
  onCode,
  onGps,
  onTurnOnLocation,
}: {
  type: 'in' | 'out' | null;
  expected?: string;
  sending: boolean;
  gps: Gps;
  onCode: (token: string) => void;
  onGps: () => void;
  onTurnOnLocation: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const now = useNow();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraOk = !isWeb && !!permission?.granted;

  return (
    <View className="flex-1 items-center justify-between px-6 pb-6">
      <View className="items-center pt-4">
        <Text className="font-bold" style={[BIG_NUMBER, { color: LIGHT }]}>
          {`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`}
        </Text>
        <Text className="mt-1 text-sm" style={{ color: `${LIGHT}99` }}>
          {longDate(todayYmd(), lang)}
        </Text>
      </View>

      <View className="items-center gap-5">
        <View style={{ width: FRAME, height: FRAME }} className="items-center justify-center overflow-hidden rounded-[28px]">
          <View className="absolute inset-0" style={{ backgroundColor: '#FFFFFF0F', borderRadius: 28 }} />
          {cameraOk && !sending && (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => data && onCode(data)}
            />
          )}
          {sending ? (
            <View className="items-center gap-3">
              <ActivityIndicator size="large" color={LIGHT} />
              <Text style={{ color: LIGHT }}>{t('scan.recording')}</Text>
            </View>
          ) : cameraOk ? (
            <ScanLine />
          ) : (
            <CameraBlocked permission={permission} onAllow={requestPermission} />
          )}
          <Corners />
        </View>

        <Text className="text-center text-base font-medium" style={{ color: LIGHT }}>
          {t('scan.pointCamera')}
        </Text>
      </View>

      <View className="w-full items-center gap-3">
        <View className="flex-row flex-wrap justify-center gap-2">
          <Chip
            icon={MapPin}
            text={t(gps.status === 'found' ? 'scan.locationFound' : gps.status === 'off' ? 'scan.turnOnLocation' : 'scan.locationFinding')}
            tone={gps.status === 'found' ? GREEN : gps.status === 'off' ? RED : `${LIGHT}B3`}
            // Off: tapping asks again (or opens Settings / the phone's "turn on location" dialog).
            onPress={gps.status === 'off' ? onTurnOnLocation : undefined}
          />
          {expected && type && (
            <Chip icon={Clock3} text={t('scan.expectedAt', { slot: t(type === 'in' ? 'scan.checkIn' : 'scan.checkOut'), time: expected })} tone={SCAN_ACCENT} />
          )}
        </View>
        {/* For sites with no QR code: the server checks the phone's position against the site. */}
        <Pressable accessibilityRole="button" onPress={onGps} disabled={sending} hitSlop={8} className="flex-row items-center gap-1.5 py-2 active:opacity-70">
          <Icon as={Navigation} size={14} color={`${LIGHT}B3`} />
          <Text className="text-sm underline" style={{ color: `${LIGHT}B3` }}>
            {t('scan.useGps')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Inside the frame when the camera can't run: ask for it, or point to Settings. */
function CameraBlocked({ permission, onAllow }: { permission: ReturnType<typeof useCameraPermissions>[0]; onAllow: () => void }) {
  const t = useT();
  if (!isWeb && !permission) return <ActivityIndicator color={LIGHT} />;

  const askAgain = permission?.canAskAgain !== false;
  return (
    <View className="items-center gap-3 px-6">
      <Icon as={Camera} size={36} color={`${LIGHT}99`} />
      <Text className="text-center text-sm font-semibold" style={{ color: LIGHT }}>
        {t('scan.cameraTitle')}
      </Text>
      <Text className="text-center text-xs leading-5" style={{ color: `${LIGHT}99` }}>
        {isWeb ? t('scan.cameraWeb') : t('scan.cameraText')}
      </Text>
      {!isWeb && (
        <Pressable
          accessibilityRole="button"
          onPress={() => (askAgain ? onAllow() : void Linking.openSettings())}
          className="mt-1 rounded-full px-4 py-2 active:opacity-80"
          style={{ backgroundColor: LIGHT }}>
          <Text className="text-sm font-semibold" style={{ color: CAMERA_BG }}>
            {t(askAgain ? 'scan.allowCamera' : 'scan.openSettings')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** A soft line sweeping up and down inside the frame, so it feels alive while it looks for a code. */
function ScanLine() {
  const y = useSharedValue(0);
  useEffect(() => {
    // withRepeat(…, -1, true): forever, reversing each time (down, up, down…).
    y.set(withRepeat(withTiming(FRAME - 40, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  return (
    <Animated.View
      // style, not className: NativeWind doesn't style Reanimated views.
      style={[
        { position: 'absolute', top: 20, left: 24, right: 24, height: 2, borderRadius: 2, backgroundColor: SCAN_ACCENT },
        { shadowColor: SCAN_ACCENT, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
        style,
      ]}
    />
  );
}

/** Four white L-shaped corners around the frame. */
function Corners() {
  const size = 30;
  const w = 3;
  const base = { position: 'absolute' as const, width: size, height: size, borderColor: LIGHT };
  return (
    <>
      <View style={[base, { top: 0, left: 0, borderTopWidth: w, borderLeftWidth: w, borderTopLeftRadius: 28 }]} />
      <View style={[base, { top: 0, right: 0, borderTopWidth: w, borderRightWidth: w, borderTopRightRadius: 28 }]} />
      <View style={[base, { bottom: 0, left: 0, borderBottomWidth: w, borderLeftWidth: w, borderBottomLeftRadius: 28 }]} />
      <View style={[base, { bottom: 0, right: 0, borderBottomWidth: w, borderRightWidth: w, borderBottomRightRadius: 28 }]} />
    </>
  );
}

function Success({ result }: { result: ScanResult }) {
  const t = useT();
  const slot = result.slot;
  // The slot's time is in the company's own clock; with no slot (an extra scan), the phone's time.
  const at = slot?.actual_at ? clock(slot.actual_at) : hhmm();
  // Still to come today. A slot already missed is not next: its time has passed.
  const next = result.day?.slots.find((s) => !s.actual_at && s.status !== 'missing') ?? null;
  const badge = !slot
    ? null
    : slot.late_minutes > 0
      ? { text: t('common.minLate', { n: slot.late_minutes }), tone: AMBER }
      : slot.early_minutes > 0
        ? { text: t('common.minEarly', { n: slot.early_minutes }), tone: AMBER }
        : { text: t('common.onTime'), tone: GREEN };

  return (
    <View className="flex-1 justify-between px-6 pb-6">
      <View className="flex-1 items-center justify-center gap-5">
        <Animated.View entering={ZoomIn.duration(250)}>
          <View className="size-28 items-center justify-center rounded-full" style={{ backgroundColor: `${GREEN}26` }}>
            <Icon as={Check} size={52} color={GREEN} strokeWidth={2.5} />
          </View>
        </Animated.View>

        <Animated.View entering={FadeIn.duration(200)} style={{ alignItems: 'center', gap: 4 }}>
          <Text className="text-lg" style={{ color: `${LIGHT}B3` }}>
            {t(slot?.type === 'in' ? 'scan.recordedIn' : slot?.type === 'out' ? 'scan.recordedOut' : 'scan.recorded')}
          </Text>
          <Text className="font-bold" style={[BIG_NUMBER, { color: LIGHT }]}>
            {at}
          </Text>
        </Animated.View>

        <Animated.View entering={FadeIn.duration(200)} style={{ alignItems: 'center', gap: 12 }}>
          {badge && (
            <View className="rounded-full px-4 py-1.5" style={{ backgroundColor: `${badge.tone}26` }}>
              <Text className="text-sm font-semibold" style={{ color: badge.tone }}>
                {badge.text}
              </Text>
            </View>
          )}
          {result.event.work_location && (
            <View className="flex-row items-center gap-1.5">
              <Icon as={MapPin} size={14} color={`${LIGHT}99`} />
              <Text className="text-sm" style={{ color: `${LIGHT}99` }}>
                {result.event.work_location.name}
              </Text>
            </View>
          )}
        </Animated.View>
      </View>

      <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12 }}>
        <View className="rounded-2xl px-4 py-3" style={{ backgroundColor: `${LIGHT}0F` }}>
          <Text className="text-center text-sm" style={{ color: `${LIGHT}CC` }}>
            {next ? t('scan.nextThen', { slot: t(next.type === 'in' ? 'scan.checkIn' : 'scan.checkOut').toLowerCase(), time: clock(next.expected_at) }) : t('scan.allDone')}
          </Text>
        </View>
        <LightButton text={t('scan.done')} onPress={() => goBack()} />
      </Animated.View>
    </View>
  );
}

function Failure({ message, onRetry, onTurnOnLocation }: { message: string; onRetry: () => void; onTurnOnLocation?: () => void }) {
  const t = useT();
  return (
    <View className="flex-1 justify-between px-6 pb-6">
      <View className="flex-1 items-center justify-center gap-5">
        <Animated.View entering={ZoomIn.duration(250)}>
          <View className="size-28 items-center justify-center rounded-full" style={{ backgroundColor: `${RED}26` }}>
            <Icon as={X} size={52} color={RED} strokeWidth={2.5} />
          </View>
        </Animated.View>
        <Animated.View entering={FadeIn.duration(200)} style={{ alignItems: 'center', gap: 6 }}>
          <Text className="text-2xl font-bold" style={{ color: LIGHT }}>
            {t('scan.failed')}
          </Text>
          <Text className="text-center text-base leading-6" style={{ color: `${LIGHT}B3` }}>
            {message}
          </Text>
        </Animated.View>
      </View>
      <View className="gap-3">
        {onTurnOnLocation ? (
          <LightButton text={t('scan.turnOnLocation')} icon={MapPin} onPress={onTurnOnLocation} />
        ) : (
          <LightButton text={t('scan.tryAgain')} icon={RotateCcw} onPress={onRetry} />
        )}
        <Pressable accessibilityRole="button" onPress={() => goBack()} className="h-12 items-center justify-center">
          <Text style={{ color: `${LIGHT}B3` }}>{t('scan.close')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// The scanner keeps its own button: white on the dark screen, like the phone's camera controls.
function LightButton({ text, icon, onPress }: { text: string; icon?: LucideIcon; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="flex-row items-center justify-center gap-2 rounded-[14px] active:opacity-80"
      // Height as a style: `h-14` was dropped on this Pressable in testing.
      style={{ height: 54, backgroundColor: LIGHT }}>
      {icon && <Icon as={icon} size={18} color={CAMERA_BG} />}
      <Text className="text-base font-semibold" style={{ color: CAMERA_BG }}>
        {text}
      </Text>
    </Pressable>
  );
}

function RoundButton({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="size-11 items-center justify-center rounded-full"
      style={{ backgroundColor: `${LIGHT}1A` }}>
      <Icon as={icon} size={20} color={LIGHT} />
    </Pressable>
  );
}

function Chip({ icon, text, tone, onPress }: { icon: LucideIcon; text: string; tone: string; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      hitSlop={8}
      className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5 active:opacity-70"
      style={{ backgroundColor: `${tone}1F` }}>
      <Icon as={icon} size={14} color={tone} />
      <Text className={onPress ? 'text-xs font-semibold underline' : 'text-xs font-medium'} style={{ color: tone }}>
        {text}
      </Text>
    </Pressable>
  );
}

/**
 * The phone's position, found as soon as the scanner opens so it's ready by the time the code
 * is read. The last known position shows first (instant); a fresh reading replaces it.
 * `turnOn` is for when it ends up "off": it asks again, or sends the person where they can fix it.
 */
function useGps(): { gps: Gps; turnOn: () => Promise<void> } {
  const [gps, setGps] = useState<Gps>({ status: 'finding' });
  const mounted = useRef(true);
  // Android shows its own "Turn on location?" dialog once per screen visit, not on every retry.
  const askedServices = useRef(false);

  const locate = useCallback(async () => {
    const set = (next: Gps) => mounted.current && setGps(next);
    set({ status: 'finding' });
    // Shows the "Allow location?" prompt when the phone still lets the app ask.
    const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (!permission?.granted) return set({ status: 'off' });

    // Allowed, but the phone's own Location switch is off: no reading will ever come.
    if (!isWeb && !(await Location.hasServicesEnabledAsync().catch(() => true))) {
      if (Platform.OS !== 'android' || askedServices.current) return set({ status: 'off' });
      askedServices.current = true;
      // Throws when the person taps "No thanks".
      const turnedOn = await Location.enableNetworkProviderAsync().then(() => true, () => false);
      if (!turnedOn) return set({ status: 'off' });
    }

    const last = await Location.getLastKnownPositionAsync({ maxAge: 60_000 }).catch(() => null);
    if (last) set({ status: 'found', coords: pick(last.coords) });
    const fresh = await currentPosition();
    if (fresh) set({ status: 'found', coords: fresh });
    else if (!last) set({ status: 'off' });
  }, []);

  useEffect(() => {
    mounted.current = true;
    void locate();
    return () => {
      mounted.current = false;
    };
  }, [locate]);

  const turnOn = useCallback(async () => {
    if (!isWeb) {
      const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
      // Said "Don't allow" before: the phone won't show the prompt again, only Settings can.
      if (permission && !permission.granted && !permission.canAskAgain) return void Linking.openSettings();
      const servicesOn = await Location.hasServicesEnabledAsync().catch(() => true);
      if (permission?.granted && !servicesOn) {
        // iOS has no dialog for this and can't open the Location Services page directly.
        if (Platform.OS !== 'android') return void Linking.openSettings();
        askedServices.current = false;
      }
    }
    await locate();
  }, [locate]);

  return { gps, turnOn };
}

/** A fresh position, or null after 10 seconds (indoors, GPS off). Never throws. */
async function currentPosition(): Promise<Coords | null> {
  const reading = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
    .then((position) => pick(position.coords))
    .catch(() => null);
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000));
  return Promise.race([reading, timeout]);
}

function pick(coords: { latitude: number; longitude: number }): Coords {
  return { latitude: coords.latitude, longitude: coords.longitude };
}

/**
 * Scans are fast, often faster than the phone finds its position. So the scan goes straight
 * away, and only if the server says this site needs a location (code "location_required") does
 * the app wait for one and try once more. Same as the web app's lib/location.ts.
 */
async function withLocationRetry(data: ScanInput): Promise<ScanResult> {
  try {
    return await api.attendance.scan(data);
  } catch (err) {
    if (!(err instanceof ApiError) || err.code !== 'location_required' || data.latitude !== undefined) throw err;
    const position = await currentPosition();
    if (!position) throw err;
    return api.attendance.scan({ ...data, ...position });
  }
}

/** A buzz you can feel: success or error. Phones only. */
function feel(kind: 'success' | 'error') {
  if (isWeb) return;
  void Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
}

function hhmm() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
