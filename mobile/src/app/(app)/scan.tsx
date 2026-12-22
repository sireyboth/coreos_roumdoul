// Scan in / scan out. The employee points the camera at the company's QR code at the workplace;
// the phone sends it with its GPS position (same flow as the web app's /dashboard/scan).
//
// DESIGN PREVIEW: no camera or server yet. Tap the frame to try a successful scan,
// long-press it to see the error screen. The real version swaps the frame's inside for the
// camera (expo-camera) and `previewScan` for `api.attendance.scan` (POST /attendance/scan).
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, Clock3, MapPin, QrCode, RotateCcw, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { CREAM, ESPRESSO_BOTTOM, ESPRESSO_TOP, GOLD, GOLD_KBACH, KBACH_PATTERN } from '@/lib/brand';
import { previewScan, type ScanPreview, type ScanType } from '@/lib/mock/attendance';

type State =
  | { kind: 'scanning' }
  | { kind: 'sending' }
  | { kind: 'done'; result: ScanPreview }
  | { kind: 'error'; message: string };

const FRAME = 260;

// Big clock numbers. Set by hand: Tailwind's text-6xl also sets `line-height: 1`, which React
// Native reads as 1 pixel and squashes the text.
const BIG_NUMBER = { fontSize: 64, lineHeight: 72, letterSpacing: -1 } as const;

export default function Scan() {
  // Home passes what is due next, e.g. /scan?type=in&expected=08:30
  const params = useLocalSearchParams<{ type?: string; expected?: string }>();
  const type: ScanType = params.type === 'out' ? 'out' : 'in';
  const [state, setState] = useState<State>({ kind: 'scanning' });

  // Pretend the server takes a moment, like a real request would.
  const tryScan = () => {
    setState({ kind: 'sending' });
    setTimeout(() => setState({ kind: 'done', result: previewScan(type) }), 900);
  };
  const tryError = () => {
    setState({ kind: 'sending' });
    setTimeout(() => setState({ kind: 'error', message: "You're 350 m from Showroom, Toul Kork. Move closer and scan again." }), 900);
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: ESPRESSO_TOP }}>
      <StatusBar style="light" />
      {/* absoluteFill as a style: the class version stopped halfway down on a full-height screen. */}
      <Image source={KBACH_PATTERN} resizeMode="repeat" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', tintColor: GOLD_KBACH, opacity: 0.05 }]} />

      <View className="flex-row items-center justify-between px-5 pt-2">
        <RoundButton icon={X} label="Close" onPress={() => router.back()} />
        <Text className="text-base font-semibold" style={{ color: CREAM }}>
          {type === 'in' ? 'Check in' : 'Check out'}
        </Text>
        {/* Same width as the close button, so the title stays centred. */}
        <View className="size-11" />
      </View>

      {state.kind === 'done' ? (
        <Success result={state.result} expectedOut="17:30" />
      ) : state.kind === 'error' ? (
        <Failure message={state.message} onRetry={() => setState({ kind: 'scanning' })} />
      ) : (
        <Scanner type={type} expected={params.expected} sending={state.kind === 'sending'} onTap={tryScan} onLongPress={tryError} />
      )}
    </SafeAreaView>
  );
}

function Scanner({
  type,
  expected,
  sending,
  onTap,
  onLongPress,
}: {
  type: ScanType;
  expected?: string;
  sending: boolean;
  onTap: () => void;
  onLongPress: () => void;
}) {
  const now = useNow();

  return (
    <View className="flex-1 items-center justify-between px-6 pb-6">
      <View className="items-center pt-6">
        <Text className="font-bold" style={[BIG_NUMBER, { color: CREAM }]}>{hhmm(now)}</Text>
        <Text className="mt-1 text-sm" style={{ color: `${CREAM}99` }}>{longDate(now)}</Text>
      </View>

      <View className="items-center gap-5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan the QR code"
          disabled={sending}
          onPress={onTap}
          onLongPress={onLongPress}
          style={{ width: FRAME, height: FRAME }}
          className="items-center justify-center overflow-hidden rounded-[28px]">
          {/* Where the camera picture will be. */}
          <View className="absolute inset-0" style={{ backgroundColor: `${ESPRESSO_BOTTOM}CC`, borderRadius: 28 }} />
          {sending ? (
            <View className="items-center gap-3">
              <ActivityIndicator size="large" color={GOLD} />
              <Text style={{ color: CREAM }}>Recording...</Text>
            </View>
          ) : (
            <>
              <Icon as={QrCode} size={72} color={`${CREAM}33`} />
              <ScanLine />
            </>
          )}
          <Corners />
        </Pressable>

        <Text className="text-center text-base font-medium" style={{ color: CREAM }}>
          Point your camera at the QR code{'\n'}at your workplace
        </Text>
      </View>

      <View className="w-full gap-3">
        <View className="flex-row justify-center gap-2">
          <Chip icon={MapPin} text="Location found" tone="#34D399" />
          {expected && <Chip icon={Clock3} text={`${type === 'in' ? 'Check in' : 'Check out'} at ${expected}`} tone={GOLD_KBACH} />}
        </View>
        <Text className="text-center text-xs" style={{ color: `${CREAM}66` }}>
          Design preview: tap the frame to scan, hold it to see an error.
        </Text>
      </View>
    </View>
  );
}

/** Gold line sweeping up and down inside the frame, so it feels alive while it looks for a code. */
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
        { position: 'absolute', top: 20, left: 24, right: 24, height: 2, borderRadius: 2, backgroundColor: GOLD },
        { shadowColor: GOLD, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
        style,
      ]}
    />
  );
}

/** Four gold L-shaped corners around the frame. */
function Corners() {
  const size = 34;
  const w = 4;
  const base = { position: 'absolute' as const, width: size, height: size, borderColor: GOLD };
  return (
    <>
      <View style={[base, { top: 0, left: 0, borderTopWidth: w, borderLeftWidth: w, borderTopLeftRadius: 28 }]} />
      <View style={[base, { top: 0, right: 0, borderTopWidth: w, borderRightWidth: w, borderTopRightRadius: 28 }]} />
      <View style={[base, { bottom: 0, left: 0, borderBottomWidth: w, borderLeftWidth: w, borderBottomLeftRadius: 28 }]} />
      <View style={[base, { bottom: 0, right: 0, borderBottomWidth: w, borderRightWidth: w, borderBottomRightRadius: 28 }]} />
    </>
  );
}

function Success({ result, expectedOut }: { result: ScanPreview; expectedOut: string }) {
  const isIn = result.type === 'in';
  const badge =
    result.late_minutes > 0
      ? { text: `${result.late_minutes} min late`, tone: '#FBBF24' }
      : result.early_minutes > 0
        ? { text: `${result.early_minutes} min early`, tone: '#FBBF24' }
        : { text: 'On time', tone: '#34D399' };

  return (
    <View className="flex-1 justify-between px-6 pb-6">
      <View className="flex-1 items-center justify-center gap-5">
        <Animated.View entering={ZoomIn.springify().damping(12)}>
          <View className="size-32 items-center justify-center rounded-full" style={{ backgroundColor: `${GOLD}26`, borderWidth: 3, borderColor: GOLD }}>
            <Icon as={Check} size={60} color={GOLD} strokeWidth={3} />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(150).duration(300)} style={{ alignItems: 'center', gap: 4 }}>
          <Text className="text-lg" style={{ color: `${CREAM}B3` }}>{isIn ? 'Checked in' : 'Checked out'}</Text>
          <Text className="font-bold" style={[BIG_NUMBER, { color: CREAM }]}>{result.at}</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(250).duration(300)} style={{ alignItems: 'center', gap: 12 }}>
          <View className="rounded-full px-4 py-1.5" style={{ backgroundColor: `${badge.tone}26` }}>
            <Text className="text-sm font-semibold" style={{ color: badge.tone }}>{badge.text}</Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <Icon as={MapPin} size={14} color={`${CREAM}99`} />
            <Text className="text-sm" style={{ color: `${CREAM}99` }}>{result.place}</Text>
          </View>
        </Animated.View>
      </View>

      <Animated.View entering={FadeIn.delay(400)} style={{ gap: 12 }}>
        <View className="rounded-2xl px-4 py-3" style={{ backgroundColor: `${CREAM}0F` }}>
          <Text className="text-center text-sm" style={{ color: `${CREAM}CC` }}>
            {isIn ? `Next: check out at ${expectedOut}` : 'All done for today. See you tomorrow.'}
          </Text>
        </View>
        <GoldButton text="Done" onPress={() => router.back()} />
      </Animated.View>
    </View>
  );
}

function Failure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="flex-1 justify-between px-6 pb-6">
      <View className="flex-1 items-center justify-center gap-5">
        <Animated.View entering={ZoomIn.springify().damping(12)}>
          <View className="size-28 items-center justify-center rounded-full" style={{ backgroundColor: '#F8717126', borderWidth: 3, borderColor: '#F87171' }}>
            <Icon as={X} size={52} color="#F87171" strokeWidth={3} />
          </View>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(150).duration(300)} style={{ alignItems: 'center', gap: 6 }}>
          <Text className="text-2xl font-bold" style={{ color: CREAM }}>Not recorded</Text>
          <Text className="text-center text-base" style={{ color: `${CREAM}B3` }}>{message}</Text>
        </Animated.View>
      </View>
      <View className="gap-3">
        <GoldButton text="Try again" icon={RotateCcw} onPress={onRetry} />
        <Pressable accessibilityRole="button" onPress={() => router.back()} className="h-12 items-center justify-center">
          <Text style={{ color: `${CREAM}B3` }}>Close</Text>
        </Pressable>
      </View>
    </View>
  );
}

function GoldButton({ text, icon, onPress }: { text: string; icon?: typeof Check; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="flex-row items-center justify-center gap-2 rounded-2xl active:opacity-80"
      // Height as a style: `h-14` was dropped on this Pressable in testing.
      style={{ height: 56, backgroundColor: GOLD }}>
      {icon && <Icon as={icon} size={18} color={ESPRESSO_TOP} />}
      <Text className="text-base font-semibold" style={{ color: ESPRESSO_TOP }}>{text}</Text>
    </Pressable>
  );
}

function RoundButton({ icon, label, onPress }: { icon: typeof X; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="size-11 items-center justify-center rounded-full"
      style={{ backgroundColor: `${CREAM}1A` }}>
      <Icon as={icon} size={20} color={CREAM} />
    </Pressable>
  );
}

function Chip({ icon, text, tone }: { icon: typeof X; text: string; tone: string }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5" style={{ backgroundColor: `${tone}1F` }}>
      <Icon as={icon} size={14} color={tone} />
      <Text className="text-xs font-medium" style={{ color: tone }}>{text}</Text>
    </View>
  );
}

/** The current time, updated every second so the big clock ticks over on the minute. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function hhmm(d: Date) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function longDate(d: Date) {
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
