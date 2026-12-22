// The espresso header used at the top of sign-in and home: dark coffee gradient, faint gold
// kbach pattern, a large kbach flower peeking from the top-right corner, and a wavy bottom edge.
import { useColorScheme } from 'nativewind';
import { useId } from 'react';
import { Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { ESPRESSO_BOTTOM, ESPRESSO_TOP, GOLD_KBACH, KBACH_FLOWER, KBACH_PATTERN } from '@/lib/brand';
import { THEME } from '@/lib/theme';

type Props = {
  /** Height below the status bar / notch. */
  height: number;
  children?: React.ReactNode;
};

export function EspressoHeader({ height, children }: Props) {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const pageColour = THEME[colorScheme === 'dark' ? 'dark' : 'light'].background;
  // Some previews (web, emulators) report no top inset, which put content under the
  // camera notch. Never start the content higher than a notch is tall.
  const top = Math.max(insets.top, 54);
  // Each header needs its own gradient id: with two screens open (home under attendance), a
  // shared "espresso" id made the second header point at the first one's gradient and draw nothing.
  const gradientId = `espresso${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <View className="overflow-hidden" style={{ height: height + top }}>
      <Svg width="100%" height="100%" style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor={ESPRESSO_TOP} />
            <Stop offset="1" stopColor={ESPRESSO_BOTTOM} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
      </Svg>
      {/* tintColor paints the images' lines gold, like the web's CSS mask does. */}
      <Image source={KBACH_PATTERN} resizeMode="repeat" className="absolute inset-0 h-full w-full" style={{ tintColor: GOLD_KBACH, opacity: 0.08 }} />
      <Image
        source={KBACH_FLOWER}
        resizeMode="contain"
        className="absolute"
        // Flower is 889x829; push it half off the corner so only part of it shows.
        style={{ width: 280, height: 261, top: top - 70, right: -110, tintColor: GOLD_KBACH, opacity: 0.3 }}
      />

      <View style={{ paddingTop: top + 20 }}>{children}</View>

      {/* The wave is drawn in the page colour on top, which "cuts" a curve into the bottom edge. */}
      <Svg width="100%" height={110} viewBox="0 0 400 110" preserveAspectRatio="none" style={{ position: 'absolute', bottom: -1 }}>
        <Path d="M0 60 C60 110 120 40 200 70 C280 100 340 0 400 20 V110 H0 Z" fill={pageColour} />
      </Svg>
    </View>
  );
}
