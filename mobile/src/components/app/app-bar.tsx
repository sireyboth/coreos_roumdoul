// The one top bar of the app, on every screen (sign-in too; only the full-screen camera
// has none). It sits above the screen's scrolling content, so it stays put while the page
// moves, and always holds the language switch and the light/dark button. On the left: the
// brand on Home, a Back button everywhere else, so Back never scrolls out of reach.
// Signed-in screens get it from their Stack's `header` option ((app)/_layout.tsx); the
// few screens outside that Stack draw it themselves (sign-in, the no-employee screen).
import type { Href } from 'expo-router';
import { ArrowLeft, Moon, Sun, SunMoon, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Rect } from 'react-native-svg';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useLang, useSetLang, useT, type Lang } from '@/lib/i18n';
import { goBack } from '@/lib/nav';
import { useReveal } from '@/lib/reveal';
import { useColors } from '@/lib/theme';
import { useThemeMode, type ThemeMode } from '@/lib/theme-mode';
import { cn } from '@/lib/utils';

type Props = {
  /** A Back button in the brand's place. */
  back?: boolean;
  /** Where Back goes when there is no screen behind this one. */
  backTo?: Href;
  /** Sign-in fades its page while the words change; elsewhere the language just switches. */
  onLanguageChange?: (lang: Lang) => void;
};

export function AppBar({ back = false, backTo, onLanguageChange }: Props) {
  const insets = useSafeAreaInsets();
  const setLang = useSetLang();

  return (
    // Some previews (web, emulators) report no top inset: never start higher than a notch is tall.
    <View className="border-b border-border/60 bg-background" style={{ paddingTop: Math.max(insets.top, 44) }}>
      <View className="h-14 flex-row items-center justify-between gap-3 px-5">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          {back ? (
            <BackButton onPress={() => goBack(backTo)} />
          ) : (
            <>
              <BrandMark />
              <Text className="text-[17px] font-bold tracking-tight text-foreground" numberOfLines={1}>
                CoreOS
              </Text>
            </>
          )}
        </View>
        <View className="shrink-0 flex-row items-center gap-2">
          <ThemeButton />
          <LanguageSwitch onChange={onLanguageChange ?? setLang} />
        </View>
      </View>
    </View>
  );
}

// An arrow, not a chevron: chevrons in this app step through months.
function BackButton({ onPress }: { onPress: () => void }) {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      onPress={onPress}
      hitSlop={8}
      className="h-11 shrink flex-row items-center gap-2 rounded-full border border-border bg-card pl-3 pr-4 active:bg-muted">
      <Icon as={ArrowLeft} size={20} strokeWidth={2.4} className="text-foreground" />
      <Text className="shrink text-[15px] font-semibold text-foreground" numberOfLines={1}>
        {t('common.back')}
      </Text>
    </Pressable>
  );
}

function BrandMark() {
  const colors = useColors();
  return (
    <View className="size-9 items-center justify-center rounded-xl bg-foreground">
      <Svg width={22} height={22} viewBox="0 0 28 28">
        <Rect x="3" y="3" width="9" height="9" rx="2.5" fill={colors.background} />
        <Rect x="16" y="3" width="9" height="9" rx="2.5" fill={colors.background} opacity={0.5} />
        <Rect x="3" y="16" width="9" height="9" rx="2.5" fill={colors.background} opacity={0.5} />
        <Circle cx="20.5" cy="20.5" r="4.5" fill={colors.primary} />
      </Svg>
    </View>
  );
}

// Auto (follow the phone) > Light > Dark > Auto. The icon shows the current choice, and the
// new look grows as a circle from the button (lib/reveal.tsx). Saved on the phone.
const NEXT_MODE: Record<ThemeMode, ThemeMode> = { auto: 'light', light: 'dark', dark: 'auto' };
const MODE_ICON: Record<ThemeMode, LucideIcon> = { auto: SunMoon, light: Sun, dark: Moon };
const MODE_LABEL = { auto: 'profile.themeAuto', light: 'profile.themeLight', dark: 'profile.themeDark' } as const;

function ThemeButton() {
  const t = useT();
  const reveal = useReveal();
  const { mode, setMode } = useThemeMode();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profile.theme')}
      accessibilityValue={{ text: t(MODE_LABEL[mode]) }}
      hitSlop={6}
      onPress={(event) => reveal(event, () => setMode(NEXT_MODE[mode]))}
      className="size-10 items-center justify-center rounded-full border border-border bg-card active:bg-muted">
      <Icon as={MODE_ICON[mode]} size={17} className="text-foreground" />
    </Pressable>
  );
}

// Each option is a fixed 44px wide, so the dark thumb can slide by a known distance.
const LANG_OPTION_WIDTH = 44;
const LANG_OPTIONS: { value: Lang; label: string }[] = [
  { value: 'km', label: 'ខ្មែរ' },
  { value: 'en', label: 'EN' },
];

function LanguageSwitch({ onChange }: { onChange: (lang: Lang) => void }) {
  const t = useT();
  const lang = useLang();
  const colors = useColors();
  const index = Math.max(0, LANG_OPTIONS.findIndex((o) => o.value === lang));

  // Thumb position runs on the UI thread, like the Segmented control.
  const x = useSharedValue(index * LANG_OPTION_WIDTH);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  // Follows the language also when it changes from outside (saved choice loading at start).
  useEffect(() => {
    x.set(withSpring(index * LANG_OPTION_WIDTH, { damping: 18, stiffness: 240 }));
  }, [index, x]);

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('signIn.language')} className="flex-row items-center rounded-full border border-border bg-card p-1">
      {/* style, not className: NativeWind doesn't style Reanimated views. */}
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', top: 4, left: 4, width: LANG_OPTION_WIDTH, height: 30, borderRadius: 999, backgroundColor: colors.foreground }, thumb]}
      />
      {LANG_OPTIONS.map((option, i) => {
        const active = option.value === lang;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => {
              if (active) return;
              // Move the thumb on the tap itself; the words change a moment later.
              x.set(withSpring(i * LANG_OPTION_WIDTH, { damping: 18, stiffness: 240 }));
              onChange(option.value);
            }}
            style={{ width: LANG_OPTION_WIDTH }}
            className="h-[30px] items-center justify-center rounded-full">
            <Text className={cn('text-xs font-semibold', active ? 'text-background' : 'text-muted-foreground')}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
