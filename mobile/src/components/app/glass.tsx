// Glass surfaces, like Apple's. What "glass" really is depends on the phone:
//   - iPhone on iOS 26+: Apple's own Liquid Glass (expo-glass-effect).
//   - Older iPhones and the web preview: a real blur (expo-blur) where something moves behind it.
//   - Android: a see-through tint, no blur. Blurring there is slow on ordinary phones, so
//     surfaces that float over text are made nearly solid instead, to stay readable.
// Docs: docs.expo.dev/versions/v58.0.0/sdk/glass-effect and /sdk/blur-view
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useColorScheme } from 'nativewind';
import type { ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

// Both checks: some iOS 26 betas say glass is there but crash when it is used.
export const HAS_LIQUID_GLASS = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
export const HAS_BLUR = Platform.OS !== 'android';

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const LIGHT = {
  fill: 'rgba(255,255,255,0.42)',
  /** Floats over scrolling text (the tab bar), without a blur behind it. */
  solid: 'rgba(250,248,247,0.95)',
  /** A tile lifted off the page. */
  lifted: 'rgba(255,250,245,0.84)',
  border: 'rgba(255,255,255,0.75)',
  chip: 'rgba(255,255,255,0.62)',
  /** Small grey text on glass: darker than the usual grey, because the backdrop has colour. */
  muted: '#54505A',
  shadow: 'inset 0px 1px 0px rgba(255,255,255,0.9), 0px 8px 24px rgba(70,40,15,0.10)',
};

const DARK: typeof LIGHT = {
  fill: 'rgba(255,255,255,0.09)',
  solid: 'rgba(32,29,30,0.95)',
  lifted: 'rgba(66,56,54,0.88)',
  border: 'rgba(255,255,255,0.17)',
  chip: 'rgba(255,255,255,0.13)',
  muted: '#C2C0C6',
  shadow: 'inset 0px 1px 0px rgba(255,255,255,0.22), 0px 8px 24px rgba(0,0,0,0.28)',
};

/** Glass colours for the current light/dark theme. */
export function useGlass() {
  const { colorScheme } = useColorScheme();
  return colorScheme === 'dark' ? DARK : LIGHT;
}

type Props = {
  children: ReactNode;
  radius?: number;
  /** Something moves behind this surface (page text under the tab bar), so it must hide it. */
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Glass({ children, radius = 24, floating = false, style }: Props) {
  const glass = useGlass();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === 'dark';

  if (HAS_LIQUID_GLASS) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme={dark ? 'dark' : 'light'} style={[{ borderRadius: radius }, style]}>
        {children}
      </GlassView>
    );
  }

  // The backdrop's colours are already soft, so a blur only shows when something else is behind.
  const blur = floating && HAS_BLUR;
  const backgroundColor = floating && !HAS_BLUR ? glass.solid : glass.fill;

  return (
    <View style={[{ borderRadius: radius, boxShadow: glass.shadow }, style]}>
      {/* The blur is cut to the rounded shape by its own wrapper: cutting the outer view would
          cut off its shadow too. */}
      <View pointerEvents="none" style={[FILL, { borderRadius: radius, overflow: 'hidden' }]}>
        {blur && <BlurView intensity={dark ? 60 : 55} tint={dark ? 'dark' : 'light'} style={FILL} />}
        <View style={[FILL, { borderRadius: radius, backgroundColor, borderWidth: 1, borderColor: glass.border }]} />
      </View>
      {children}
    </View>
  );
}
