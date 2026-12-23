// The brand background: dark coffee gradient with the gold kbach pattern over it. Fills its
// parent. Used by the profile cover, Home's today card and EspressoHeader.
import { useId } from 'react';
import { Image } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ESPRESSO_BOTTOM, ESPRESSO_TOP, GOLD_KBACH, KBACH_PATTERN } from '@/lib/brand';

type Props = {
  /** How strongly the gold pattern shows, 0 to 1. */
  pattern?: number;
  /** Below 1 lets what is behind shine through. */
  opacity?: number;
};

export function EspressoKbach({ pattern = 0.08, opacity = 1 }: Props) {
  // Each one needs its own gradient id: with two on screen, a shared id makes the second point
  // at the first one's gradient and draw nothing.
  const id = `espresso${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <>
      <Svg width="100%" height="100%" style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor={ESPRESSO_TOP} />
            <Stop offset="1" stopColor={ESPRESSO_BOTTOM} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} opacity={opacity} />
      </Svg>
      {/* tintColor paints the image's lines gold, like the web's CSS mask does. */}
      <Image
        source={KBACH_PATTERN}
        resizeMode="repeat"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', tintColor: GOLD_KBACH, opacity: pattern }}
      />
    </>
  );
}
