// The opening: the phone's own splash (app.json: the logo on dark coffee) turns into this
// without a jump, because both show the same disc at the same size in the same place. Then the
// dancer's hand sways once, as in Apsara dance, while a gold ring opens and the kbach flower
// blooms behind it, and the whole thing melts into the app.
//
// It covers the app while the session and fonts load, so it hides that wait instead of adding
// to it. With "reduce motion" on, the phone's setting skips the movement (Reanimated's default).
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { EspressoKbach } from '@/components/brand/espresso-kbach';
import { ESPRESSO_TOP, GOLD_KBACH, KBACH_FLOWER, LOGO } from '@/lib/brand';

/** Must match `imageWidth` of expo-splash-screen in app.json, or the mark jumps at the handover. */
const MARK = 140;
const CREAM = '#FBF3E6';
const FLOWER = 400;

const INTRO_MS = 1300;
const INTRO_REDUCED_MS = 400;
const LEAVE_MS = 320;
const LOGO_WAIT_MS = 600;
/** Still loading after this long: show a spinner, so it doesn't look stuck. */
const SLOW_MS = 3000;

// The hand inside the disc, sized as in assets/images/splash-icon.png (372 of 560 high).
const HAND_HEIGHT = (MARK * 372) / 560;
const HAND_WIDTH = (HAND_HEIGHT * 265) / 372;

/** `ready`: the app underneath can be shown. */
export function Intro({ ready }: { ready: boolean }) {
  const reduced = useReducedMotion();
  const [started, setStarted] = useState(false);
  const [played, setPlayed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [gone, setGone] = useState(false);

  const sway = useSharedValue(0);
  const ring = useSharedValue(0);
  const bloom = useSharedValue(0);
  const drift = useSharedValue(0);
  const name = useSharedValue(0);
  const leave = useSharedValue(0);

  // The logo is drawn: take over from the phone's splash, and play.
  const start = () => {
    if (started) return;
    setStarted(true);
    SplashScreen.hide();
    // Back, forward, and to rest: one slow breath of the dance.
    const ease = Easing.inOut(Easing.sin);
    sway.set(withSequence(withTiming(-9, { duration: 340, easing: ease }), withTiming(6, { duration: 420, easing: ease }), withTiming(0, { duration: 380, easing: ease })));
    ring.set(withDelay(120, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) })));
    bloom.set(withDelay(180, withSpring(1, { damping: 14, stiffness: 90 })));
    // Keeps turning slowly for as long as the app is loading.
    drift.set(withRepeat(withTiming(1, { duration: 40_000, easing: Easing.linear }), -1));
    name.set(withDelay(520, withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) })));
  };

  // The logo should always load (it's inside the app), but never stay on the splash waiting for it.
  useEffect(() => {
    if (started) return;
    const timer = setTimeout(start, LOGO_WAIT_MS);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    if (!started) return;
    const done = setTimeout(() => setPlayed(true), reduced ? INTRO_REDUCED_MS : INTRO_MS);
    const late = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(done);
      clearTimeout(late);
    };
  }, [started, reduced]);

  const leaving = ready && played;
  useEffect(() => {
    if (!leaving) return;
    leave.set(withTiming(1, { duration: LEAVE_MS, easing: Easing.in(Easing.quad) }));
    const timer = setTimeout(() => setGone(true), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving, leave]);

  const pageStyle = useAnimatedStyle(() => ({ opacity: 1 - leave.get() }));
  const zoomStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + leave.get() * 0.25 }] }));
  const patternStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, bloom.get()) }));
  const flowerStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, bloom.get()) * 0.6,
    transform: [{ scale: 0.3 + bloom.get() * 0.7 }, { rotate: `${(bloom.get() - 1) * 90 + drift.get() * 360}deg` }],
  }));
  const handStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.get()}deg` }] }));
  // Opens out of the disc's edge and fades away.
  const ringStyle = useAnimatedStyle(() => ({ opacity: ring.get() === 0 ? 0 : 1 - ring.get(), transform: [{ scale: 1 + ring.get() * 0.7 }] }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: name.get(), transform: [{ translateY: (1 - name.get()) * 14 }] }));

  if (gone) return null;

  return (
    // Once it starts to leave, taps already reach the app.
    <Animated.View style={[StyleSheet.absoluteFill, styles.page, { pointerEvents: leaving ? 'none' : 'auto' }, pageStyle]}>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, patternStyle]}>
        <EspressoKbach pattern={0.1} />
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, styles.center, zoomStyle]}>
        <Animated.Image source={KBACH_FLOWER} resizeMode="contain" style={[styles.flower, flowerStyle]} />
        <Animated.View style={[styles.ring, ringStyle]} />
        <View style={styles.mark}>
          <Animated.Image source={LOGO} onLoad={start} onError={start} resizeMode="contain" style={[styles.hand, handStyle]} />
        </View>
      </Animated.View>

      <View style={styles.footer}>
        {/* Plain Text: the app's own waits for the Khmer font, which may still be loading. */}
        <Animated.View style={nameStyle}>
          <Text style={styles.name}>CoreOS</Text>
        </Animated.View>
        <View style={styles.spinner}>
          {slow && !leaving && (
            <Animated.View entering={FadeIn.duration(300)}>
              <ActivityIndicator color={GOLD_KBACH} />
            </Animated.View>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

// Styles, not classes: NativeWind doesn't style Reanimated views.
const styles = StyleSheet.create({
  page: { backgroundColor: ESPRESSO_TOP, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  // The artwork is 889 x 829.
  flower: { position: 'absolute', width: FLOWER, height: (FLOWER * 829) / 889, tintColor: GOLD_KBACH },
  mark: { width: MARK, height: MARK, borderRadius: MARK / 2, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  // Turns at the wrist, not the middle.
  hand: { width: HAND_WIDTH, height: HAND_HEIGHT, transformOrigin: '20% 75%' },
  ring: { position: 'absolute', width: MARK, height: MARK, borderRadius: MARK / 2, borderWidth: 2, borderColor: GOLD_KBACH },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 56, alignItems: 'center', gap: 18 },
  name: { color: CREAM, fontSize: 30, lineHeight: 38, fontWeight: '800', letterSpacing: 0.5 },
  spinner: { height: 24 },
});
