// A little paper confetti falling slowly behind a card's words. Put it in a box that hides its
// overflow. Nothing is drawn when the phone asks for less motion.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

const FALL_MS = 6000;
// left in %, and how far into its fall each piece starts, so they never fall in a line.
const PIECES = [
  { left: 8, start: 0, color: '#F2B5A0' },
  { left: 19, start: 0.33, color: '#D4A35A' },
  { left: 31, start: 0.11, color: '#8FA0FF' },
  { left: 46, start: 0.51, color: '#B5DDC9' },
  { left: 58, start: 0.22, color: '#F3C98F' },
  { left: 71, start: 0.65, color: '#F2B5A0' },
  { left: 83, start: 0.4, color: '#8FA0FF' },
  { left: 93, start: 0.8, color: '#D4A35A' },
];

export function Confetti() {
  const still = useReducedMotion();
  const [height, setHeight] = useState(0);
  const clock = useSharedValue(0);

  useEffect(() => {
    if (still) return;
    clock.set(withRepeat(withTiming(1, { duration: FALL_MS, easing: Easing.linear }), -1));
    return () => cancelAnimation(clock);
  }, [still, clock]);

  if (still) return null;
  return (
    <View aria-hidden pointerEvents="none" className="absolute inset-0" onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {PIECES.map((piece) => (
        <Piece key={piece.left} {...piece} clock={clock} height={height} />
      ))}
    </View>
  );
}

function Piece({ left, start, color, clock, height }: (typeof PIECES)[number] & { clock: SharedValue<number>; height: number }) {
  const style = useAnimatedStyle(() => {
    const fallen = (clock.get() + start) % 1;
    return { opacity: 1 - fallen * 0.7, transform: [{ translateY: -14 + fallen * (height + 14) }, { rotate: `${fallen * 540}deg` }] };
  });
  return <Animated.View style={[{ position: 'absolute', top: 0, left: `${left}%`, width: 7, height: 11, borderRadius: 2, backgroundColor: color }, style]} />;
}
