// The new look grows as a circle from the tapped button, like the web app (frontend/src/lib/reveal.ts).
//
//   const reveal = useReveal();
//   <Pressable onPress={(e) => reveal(e, () => setMode('dark'))} />
//
// Web preview: the browser's View Transitions API, same as the web app.
// Phone: there is no such API, so we copy it by hand with screenshots of the app:
//   1. take a picture of the old screen and lay it over everything,
//   2. make the change underneath, then take a picture of the new screen,
//   3. grow a circle showing the new picture from the tap point, then remove both pictures.
// If a picture fails, or the person asked their phone for less motion, the change is instant.
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Image, Platform, View, useWindowDimensions, type GestureResponderEvent, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { captureRef } from 'react-native-view-shot';

import { flushSync } from '@/lib/flush-sync';

const DURATION = 500;

type Origin = { x: number; y: number };
type Reveal = (event: GestureResponderEvent, change: () => void) => void;

const RevealContext = createContext<Reveal | null>(null);

// Wait until React Native has drawn the latest state, so the picture shows it.
const nextFrames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

export function RevealProvider({ children }: { children: ReactNode }) {
  const rootRef = useRef<ViewInstance>(null);
  const { width, height } = useWindowDimensions();
  const [shots, setShots] = useState<{ old: string; next?: string; origin: Origin } | null>(null);
  const radius = useSharedValue(0);
  const busy = useRef(false);

  const reveal = useCallback<Reveal>(
    (event, change) => {
      const origin = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
      // How big the circle must grow to cover the farthest corner.
      const full = Math.hypot(Math.max(origin.x, width - origin.x), Math.max(origin.y, height - origin.y));

      if (Platform.OS === 'web') {
        revealOnWeb(origin, full, change);
        return;
      }
      if (busy.current) {
        change();
        return;
      }
      busy.current = true;

      void (async () => {
        try {
          if (await AccessibilityInfo.isReduceMotionEnabled()) throw new Error('reduce motion');
          const old = await captureRef(rootRef, { format: 'jpg', quality: 0.9 });
          radius.set(0);
          setShots({ old, origin });
          await nextFrames();
          change();
          await nextFrames();
          const next = await captureRef(rootRef, { format: 'jpg', quality: 0.9 });
          setShots({ old, next, origin });
          radius.set(withTiming(full, { duration: DURATION, easing: Easing.bezier(0.4, 0, 0.2, 1) }));
          setTimeout(() => {
            setShots(null);
            busy.current = false;
          }, DURATION + 50);
        } catch {
          // No animation then, but the switch itself must still happen (once).
          setShots(null);
          busy.current = false;
          change();
        }
      })();
    },
    [width, height, radius]
  );

  return (
    <RevealContext.Provider value={reveal}>
      <View ref={rootRef} collapsable={false} style={{ flex: 1 }}>
        {children}
      </View>
      {shots && (
        <View pointerEvents="auto" style={{ position: 'absolute', top: 0, left: 0, width, height }}>
          <Image source={{ uri: shots.old }} style={{ width, height }} />
          {shots.next && <Circle uri={shots.next} origin={shots.origin} radius={radius} width={width} height={height} />}
        </View>
      )}
    </RevealContext.Provider>
  );
}

// A round window centred on the tap; the new picture inside it is moved the other way,
// so it stays lined up with the screen while the window grows.
function Circle({ uri, origin, radius, width, height }: { uri: string; origin: Origin; radius: SharedValue<number>; width: number; height: number }) {
  const windowStyle = useAnimatedStyle(() => {
    const r = radius.get();
    return { left: origin.x - r, top: origin.y - r, width: r * 2, height: r * 2, borderRadius: r };
  });
  const pictureStyle = useAnimatedStyle(() => {
    const r = radius.get();
    return { left: r - origin.x, top: r - origin.y };
  });

  return (
    <Animated.View style={[{ position: 'absolute', overflow: 'hidden' }, windowStyle]}>
      <Animated.Image source={{ uri }} style={[{ position: 'absolute', width, height }, pictureStyle]} />
    </Animated.View>
  );
}

// ---- Web preview: same technique and timing as the web app ----

const WEB_CSS = `
::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
::view-transition-new(root) { animation: theme-reveal ${DURATION}ms cubic-bezier(0.4, 0, 0.2, 1); }
@keyframes theme-reveal {
  from { clip-path: circle(0 at var(--reveal-x, 50%) var(--reveal-y, 50%)); }
  to { clip-path: circle(var(--reveal-r, 150%) at var(--reveal-x, 50%) var(--reveal-y, 50%)); }
}`;

function revealOnWeb(origin: Origin, full: number, change: () => void) {
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }
  if (!document.getElementById('theme-reveal-css')) {
    const style = document.createElement('style');
    style.id = 'theme-reveal-css';
    style.textContent = WEB_CSS;
    document.head.appendChild(style);
  }
  const root = document.documentElement;
  root.style.setProperty('--reveal-x', `${origin.x}px`);
  root.style.setProperty('--reveal-y', `${origin.y}px`);
  root.style.setProperty('--reveal-r', `${full}px`);
  // The new page must be fully drawn before the callback ends, so React renders at once.
  doc.startViewTransition(() => flushSync(change));
}

export function useReveal(): Reveal {
  const value = useContext(RevealContext);
  if (!value) throw new Error('useReveal must be used inside <RevealProvider>');
  return value;
}
