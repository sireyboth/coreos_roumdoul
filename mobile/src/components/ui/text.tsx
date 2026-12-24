import { BUILT_IN_KHMER, khmerFamily, khmerRoom } from '@/lib/fonts';
import { useLang } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Slot } from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { Platform, Text as RNText, type Role } from 'react-native';

const textVariants = cva(
  cn(
    'text-foreground text-base',
    Platform.select({
      web: 'select-text',
    })
  ),
  {
    variants: {
      variant: {
        default: '',
        h1: cn(
          'text-center text-4xl font-extrabold tracking-tight',
          Platform.select({ web: 'scroll-m-20 text-balance' })
        ),
        h2: cn(
          'border-border border-b pb-2 text-3xl font-semibold tracking-tight',
          Platform.select({ web: 'scroll-m-20 first:mt-0' })
        ),
        h3: cn('text-2xl font-semibold tracking-tight', Platform.select({ web: 'scroll-m-20' })),
        h4: cn('text-xl font-semibold tracking-tight', Platform.select({ web: 'scroll-m-20' })),
        p: 'mt-3 leading-7 sm:mt-6',
        blockquote: 'mt-4 border-l-2 pl-3 italic sm:mt-6 sm:pl-6',
        code: cn(
          'bg-muted relative rounded px-[0.3rem] py-[0.2rem] font-mono text-sm font-semibold'
        ),
        lead: 'text-muted-foreground text-xl',
        large: 'text-lg font-semibold',
        small: 'text-sm font-medium leading-none',
        muted: 'text-muted-foreground text-sm',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

type TextVariantProps = VariantProps<typeof textVariants>;

type TextVariant = NonNullable<TextVariantProps['variant']>;

const ROLE: Partial<Record<TextVariant, Role>> = {
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  blockquote: Platform.select({ web: 'blockquote' as Role }),
  code: Platform.select({ web: 'code' as Role }),
};

const ARIA_LEVEL: Partial<Record<TextVariant, string>> = {
  h1: '1',
  h2: '2',
  h3: '3',
  h4: '4',
};

const TextClassContext = React.createContext<string | undefined>(undefined);

// Khmer letters live in Unicode U+1780–U+17FF (plus the Khmer symbols block U+19E0–U+19FF).
const KHMER = /[\u1780-\u17FF\u19E0-\u19FF]/;

/** True when the text to draw (a string, or a list with strings in it) has any Khmer letter. */
function hasKhmer(children: React.ReactNode): boolean {
  if (typeof children === 'string') return KHMER.test(children);
  if (Array.isArray(children)) return children.some((child) => typeof child === 'string' && KHMER.test(child));
  return false;
}

function Text({
  className,
  asChild = false,
  variant = 'default',
  ...props
}: React.ComponentProps<typeof RNText> &
  React.RefAttributes<typeof RNText> &
  TextVariantProps & {
    asChild?: boolean;
  }) {
  const textClass = React.useContext(TextClassContext);
  const Component = asChild ? Slot : RNText;
  const classes = cn(textVariants({ variant }), textClass, className);
  // In Khmer, use the Noto Sans Khmer file for this weight (see lib/fonts.ts). fontWeight goes
  // back to normal because the file already is that weight; asking for bold again would fake
  // an extra-thick bold on the web. iPhones use their built-in font and keep the asked weight.
  // Khmer words inside the English app (the "ខ្មែរ" language button, a Khmer leave type or
  // notification from the server) need the Khmer font too: the English font has no Khmer
  // letters, and the fallback puts vowels and subscripts in the wrong place.
  const lang = useLang();
  const khmerText = hasKhmer(props.children);
  const khmer =
    !BUILT_IN_KHMER && (lang === 'km' || khmerText)
      ? { fontFamily: khmerFamily(classes), fontWeight: 'normal' as const }
      : null;
  // Real Khmer letters also need normal letter spacing (squeezing pulls vowels and subscripts
  // off their letter) and taller lines (else the lowest vowels are cut off, e.g. in "ធ្នូ").
  const khmerShape = khmerText ? { letterSpacing: 0, ...khmerRoom(classes, !!props.numberOfLines) } : null;
  return (
    <Component
      className={classes}
      role={variant ? ROLE[variant] : undefined}
      aria-level={variant ? ARIA_LEVEL[variant] : undefined}
      {...props}
      style={khmer || khmerShape ? [props.style, khmer, khmerShape] : props.style}
    />
  );
}

export { Text, TextClassContext };
