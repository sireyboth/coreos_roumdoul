// The move between screens in the web preview. On a phone the system animates them itself (see
// `animation` in app/(app)/_layout.tsx), but in a browser they would just swap.
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, type ReactNode } from 'react';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

/** How far a screen travels, in points: enough to show the direction, short enough to feel quick. */
const DISTANCE = 48;
const DURATION = 260;

type Props = {
  /** Where the screen comes from when it opens. Coming back to it is always from the left. */
  from: 'right' | 'bottom' | 'none';
  children: ReactNode;
};

export function PageEnter({ from, children }: Props) {
  const still = useReducedMotion();
  // 1 = about to open, 0 = in place, -1 = behind another screen.
  const place = useSharedValue(1);
  const opened = useRef(false);

  useFocusEffect(
    useCallback(() => {
      place.set(opened.current ? -1 : 1);
      opened.current = true;
      place.set(withTiming(0, { duration: DURATION, easing: Easing.out(Easing.cubic) }));
      return () => place.set(-1);
    }, [place]),
  );

  const style = useAnimatedStyle(() => {
    const at = place.get();
    const move = still || (at > 0 && from === 'none') ? 0 : at * DISTANCE;
    const up = from === 'bottom' && at > 0;
    return {
      opacity: interpolate(Math.abs(at), [0, 1], [1, 0]),
      transform: [{ translateX: up ? 0 : move }, { translateY: up ? move : 0 }],
    };
  });

  return <Animated.View style={[{ flex: 1 }, style]}>{children}</Animated.View>;
}
