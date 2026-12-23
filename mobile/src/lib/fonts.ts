// Khmer text uses Noto Sans Khmer, the same font as the web app, so it looks the same on
// every phone instead of whatever Khmer font the phone happens to have (some have none).
//
// A loaded font file is one weight only: asking a custom font for "bold" doesn't pick its
// bold file (Android ignores it, browsers fake it by smearing the regular one). So each
// weight is its own font name, and khmerFamily() picks the file that matches the text's
// font-* class.
import {
  NotoSansKhmer_400Regular,
  NotoSansKhmer_500Medium,
  NotoSansKhmer_600SemiBold,
  NotoSansKhmer_700Bold,
  NotoSansKhmer_800ExtraBold,
} from '@expo-google-fonts/noto-sans-khmer';

/** Passed to useFonts() in the root layout. */
export const KHMER_FONTS = {
  NotoSansKhmer_400Regular,
  NotoSansKhmer_500Medium,
  NotoSansKhmer_600SemiBold,
  NotoSansKhmer_700Bold,
  NotoSansKhmer_800ExtraBold,
};

const BY_CLASS: Record<string, keyof typeof KHMER_FONTS> = {
  'font-thin': 'NotoSansKhmer_400Regular',
  'font-extralight': 'NotoSansKhmer_400Regular',
  'font-light': 'NotoSansKhmer_400Regular',
  'font-normal': 'NotoSansKhmer_400Regular',
  'font-medium': 'NotoSansKhmer_500Medium',
  'font-semibold': 'NotoSansKhmer_600SemiBold',
  'font-bold': 'NotoSansKhmer_700Bold',
  'font-extrabold': 'NotoSansKhmer_800ExtraBold',
  'font-black': 'NotoSansKhmer_800ExtraBold',
};

/** The Khmer font file for a class list like "text-lg font-bold". The last font-* wins, as in CSS. */
export function khmerFamily(className: string | undefined): string {
  const weights = className?.match(/\bfont-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)\b/g);
  return BY_CLASS[weights?.at(-1) ?? 'font-normal'];
}

// Tailwind's named text sizes, in px.
const NAMED_SIZE: Record<string, number> = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36 };
// Khmer stacks vowels and subscripts above and below the letter, so it needs taller lines than English.
const KHMER_LINE = 1.6;
// The lowest vowels ("ធ្នូ", "បញ្ចូល") reach 0.58 of the text size below the baseline; the line
// above leaves 0.41. Text with a line limit is cut at its box, so it gets the rest as padding,
// with an equal negative margin so nothing around it moves (labels stay centred in pills).
const KHMER_BELOW = 0.2;

/**
 * The room Khmer text needs for a class list like "text-[30px] leading-9": a taller line
 * (unless the classes already ask for one) and, when `limited` (numberOfLines), space below.
 * Empty when the classes name no size we know.
 */
export function khmerRoom(className: string, limited: boolean): { lineHeight?: number; paddingBottom?: number; marginBottom?: number } {
  const size = /(?:^|\s)text-(?:\[([\d.]+)px\]|(xs|sm|base|lg|xl|2xl|3xl|4xl))(?=\s|$)/.exec(className);
  if (!size) return {};
  const px = size[1] ? Number(size[1]) : NAMED_SIZE[size[2]];
  const needed = Math.ceil(px * KHMER_LINE);
  const below = Math.ceil(px * KHMER_BELOW);
  const leading = /(?:^|\s)leading-(?:\[([\d.]+)px\]|(\d+))(?=\s|$)/.exec(className);
  const asked = leading ? (leading[1] ? Number(leading[1]) : Number(leading[2]) * 4) : 0;
  return {
    ...(asked < needed && { lineHeight: needed }),
    ...(limited && { paddingBottom: below, marginBottom: -below }),
  };
}
