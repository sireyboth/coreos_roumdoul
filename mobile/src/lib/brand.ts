// The app's colours that need real values (SVG, `style`, tints with transparency).
// Everything else uses the theme classes from src/global.css (bg-card, text-primary, ...).
//
// The look: neutral surfaces, ink-black for the one main action on a screen, and a single
// accent (the web app's indigo) for today, selection and progress. Status colours are only
// ever shown as a soft tint: the colour at ~12% behind text in the same colour.

import { useColorScheme } from 'nativewind';

// Plain hex (not hsl) so a tint can be made by adding an alpha: `${tone.red}14`.
// Dark mode uses brighter shades of the same colours: the light-mode ones are too dim on a
// near-black page. `accent` matches --primary in global.css for each theme.
const TONE_LIGHT = {
  green: '#059669', // on time, present, approved, checked in
  amber: '#D97706', // late, early, waiting
  red: '#DC2626', // absent, missed, rejected
  blue: '#2563EB', // leave
  violet: '#7C3AED', // public holiday
  gray: '#71717A', // day off, cancelled, checked out
  accent: '#4F46E5', // indigo: today, selection, progress bars, a work day still ahead
};

const TONE_DARK: typeof TONE_LIGHT = {
  green: '#34D399',
  amber: '#FBBF24',
  red: '#F87171',
  blue: '#60A5FA',
  violet: '#A78BFA',
  gray: '#A1A1AA',
  accent: '#7E77F8',
};

export type Tone = keyof typeof TONE_LIGHT;

/** The status colours and accent for the current light/dark theme. */
export function useTone() {
  const { colorScheme } = useColorScheme();
  return colorScheme === 'dark' ? TONE_DARK : TONE_LIGHT;
}

/** The camera screen is always dark, whatever the phone's theme. */
export const CAMERA_BG = '#0A0A0B';

// --- Espresso + gold: the brand's dark kbach look -------------------------------------------
// Drawn by components/brand/espresso-kbach.tsx (profile cover, Home's today card).
export const ESPRESSO_TOP = '#1F1410';
export const ESPRESSO_BOTTOM = '#3A2418';
export const GOLD_KBACH = '#D4A35A';
export const KBACH_FLOWER = require('../../assets/images/brand/roumdolkbach.png');
export const KBACH_PATTERN = require('../../assets/images/brand/kbach-pattern.webp');

/** The Roumdoul logo (an Apsara dancer's hand), always on a white disc as in the web app. 265 x 372. */
export const LOGO = require('../../assets/images/brand/logo.png');
