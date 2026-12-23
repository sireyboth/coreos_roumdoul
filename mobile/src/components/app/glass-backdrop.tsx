// The soft colours behind the glass on Home: a few big blurred spots that drift very slowly.
// Without colour behind it, glass just looks grey. They stand still while another screen is
// open (saves battery) and when the phone asks for less motion.
import { useIsFocused } from 'expo-router';
import { useColorScheme } from 'nativewind';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

const COLOURS = {
  light: { caramel: '#F3C98F', blue: '#BBD3F5', rose: '#F2B5A0', green: '#B5DDC9' },
  dark: { caramel: '#5E3716', blue: '#1F3D63', rose: '#6B3022', green: '#1E4A3E' },
};

// left/top in points; dx/dy is how far each spot drifts there and back.
const SPOTS = [
  { colour: 'caramel', size: 420, left: -150, top: -180, dx: 40, dy: 30 },
  { colour: 'blue', size: 440, left: 120, top: 20, dx: -36, dy: 34 },
  { colour: 'rose', size: 460, left: -190, top: 340, dx: 38, dy: -30 },
  { colour: 'green', size: 420, left: 130, top: 460, dx: -40, dy: -32 },
] as const;

export function GlassBackdrop() {
  const { colorScheme } = useColorScheme();
  const colours = COLOURS[colorScheme === 'dark' ? 'dark' : 'light'];
  const focused = useIsFocused();
  const still = useReducedMotion();
  const drift = useSharedValue(0);

  useEffect(() => {
    if (!focused || still) return;
    drift.set(withRepeat(withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(drift);
  }, [focused, still, drift]);

  return (
    <View aria-hidden pointerEvents="none" className="absolute inset-0 overflow-hidden">
      {SPOTS.map((spot) => (
        <Spot key={spot.colour} {...spot} fill={colours[spot.colour]} drift={drift} />
      ))}
    </View>
  );
}

function Spot({ colour, size, left, top, dx, dy, fill, drift }: (typeof SPOTS)[number] & { fill: string; drift: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: dx * drift.get() }, { translateY: dy * drift.get() }] }));
  const id = `spot-${colour}`;
  return (
    <Animated.View style={[{ position: 'absolute', left, top, width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={fill} stopOpacity={1} />
            <Stop offset="1" stopColor={fill} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}
