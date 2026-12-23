
import Constants from 'expo-constants';
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  IdCard,
  LockKeyhole,
  Mail,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
  type TextInputInstance,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeInLeft,
  FadeOut,
  interpolate,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/app/action-button';
import { AppBar } from '@/components/app/app-bar';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { ApiError } from '@/lib/api';
import { useLang, useSetLang, useT, type Lang } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { cn } from '@/lib/utils';

type Mode = 'staff' | 'email';
type Field = 'company' | 'employeeId' | 'email' | 'password';

export default function SignIn() {
  const t = useT();
  const km = useLang() === 'km';
  const { signIn } = useSession();

  const [mode, setMode] = useState<Mode>('staff');
  const [company, setCompany] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState<Field | null>(null);

  // Language switch: the page fades out, the words change while it is hidden, then it fades
  // back in with a small lift. Only opacity moves, so typed values and focus are kept.
  // (The theme switch uses the circle reveal instead, see ThemeToggle.)
  const setLang = useSetLang();
  const lang = useLang();
  const fade = useSharedValue(1);
  const swapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: fade.get(),
    transform: [{ translateY: interpolate(fade.get(), [0, 1], [6, 0]) }],
  }));

  useEffect(() => () => {
    if (swapTimer.current) clearTimeout(swapTimer.current);
  }, []);

  const swapWithFade = (apply: () => void) => {
    if (swapTimer.current) clearTimeout(swapTimer.current);
    fade.set(withTiming(0, { duration: 130 }));
    swapTimer.current = setTimeout(() => {
      apply();
      fade.set(withTiming(1, { duration: 260 }));
    }, 130);
  };

  const switchLang = (next: Lang) => {
    if (next !== lang) swapWithFade(() => setLang(next));
  };

  const companyRef = useRef<TextInputInstance>(null);
  const employeeIdRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const canSubmit =
    password.length > 0 &&
    (mode === 'staff'
      ? !!company.trim() && !!employeeId.trim()
      : !!email.trim()) &&
    !busy;

  const submit = async () => {
    if (!canSubmit) return;

    setBusy(true);
    setError(null);

    try {
      await signIn(
        mode === 'staff'
          ? {
              company: company.trim(),
              employee_id: employeeId.trim(),
              password,
            }
          : {
              email: email.trim(),
              password,
            }
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : t('common.somethingWrong')
      );
    } finally {
      setBusy(false);
    }
  };

  const focusProps = (field: Field) => ({
    focused: focused === field,
    onFocus: () => setFocused(field),
    onBlur: () =>
      setFocused((current) =>
        current === field ? null : current
      ),
  });

  return (
    <SafeAreaView
      edges={['bottom']}
      className="flex-1 bg-background"
    >
      {/* The app's one top bar; a language change fades this page while the words swap. */}
      <AppBar onLanguageChange={switchLang} />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          {/* Background accent */}
          <View
            pointerEvents="none"
            className="absolute right-[-100px] top-[-100px] size-[300px] rounded-full bg-primary/5"
          />

          <View className="h-8" />

          <Animated.View style={[{ flex: 1, paddingHorizontal: 24 }, bodyStyle]}>
            {/* Welcome */}
            <Animated.View entering={FadeIn.duration(200)}>
              <View className="gap-3 pb-8">
                <View className="flex-row items-center gap-2">
                  <View className="size-2 rounded-full bg-primary" />
                  <Text className="text-xs font-semibold uppercase tracking-[1.5px] text-primary">
                    {t('signIn.workspace')}
                  </Text>
                </View>

                <Text
                  className={cn(
                    'text-[36px] font-bold tracking-[-1.4px] text-foreground',
                    km && 'leading-[54px] tracking-normal'
                  )}
                >
                  {t('signIn.welcome')}
                </Text>

                <Text
                  className={cn(
                    'max-w-[310px] text-[15px] leading-[24px] text-muted-foreground',
                    km && 'leading-7'
                  )}
                >
                  {t('signIn.tagline')}
                </Text>
              </View>
            </Animated.View>

            {/* Login form */}
            <Animated.View
              entering={FadeIn.duration(200)}
            >
              <View className="gap-5">
                {/* Login method */}
                <View className="gap-2.5">
                  <Text
                    className={cn(
                      'text-[12px] font-semibold text-foreground',
                      !km && 'uppercase tracking-[1px]'
                    )}
                  >
                    {t('signIn.signInWith')}
                  </Text>

                  <View className="flex-row rounded-xl border border-border bg-card p-1">
                    <ModeButton
                      label={t('signIn.staff')}
                      icon={IdCard}
                      active={mode === 'staff'}
                      onPress={() => {
                        setMode('staff');
                        setError(null);
                        setFocused(null);
                      }}
                    />

                    <ModeButton
                      label={t('signIn.email')}
                      icon={Mail}
                      active={mode === 'email'}
                      onPress={() => {
                        setMode('email');
                        setError(null);
                        setFocused(null);
                      }}
                    />
                  </View>

                  <Text className="px-1 text-xs leading-5 text-muted-foreground">
                    {mode === 'staff'
                      ? t('signIn.companyPlaceholder')
                      : t('signIn.emailPlaceholder')}
                  </Text>
                </View>

                {/* Inputs */}
                <Animated.View
                  layout={LinearTransition.duration(220)}
                  className={cn(
                    'overflow-hidden rounded-2xl border bg-card',
                    focused
                      ? 'border-primary/60'
                      : 'border-border'
                  )}
                >
                  {mode === 'staff' ? (
                    <Animated.View
                      key="staff"
                      entering={FadeInLeft.duration(220)}
                      exiting={FadeOut.duration(80)}
                    >
                      <FieldRow
                        inputRef={companyRef}
                        label={t('signIn.company')}
                        icon={Building2}
                        value={company}
                        onChangeText={setCompany}
                        autoCapitalize="none"
                        autoCorrect={false}
                        placeholder={t('signIn.companyPlaceholder')}
                        returnKeyType="next"
                        submitBehavior="submit"
                        onSubmitEditing={() =>
                          employeeIdRef.current?.focus()
                        }
                        {...focusProps('company')}
                      />

                      <Hairline />

                      <FieldRow
                        inputRef={employeeIdRef}
                        label={t('signIn.employeeId')}
                        icon={IdCard}
                        value={employeeId}
                        onChangeText={setEmployeeId}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        placeholder={t('signIn.employeeIdPlaceholder')}
                        returnKeyType="next"
                        submitBehavior="submit"
                        onSubmitEditing={() =>
                          passwordRef.current?.focus()
                        }
                        {...focusProps('employeeId')}
                      />
                    </Animated.View>
                  ) : (
                    <Animated.View
                      key="email"
                      entering={FadeIn.duration(200)}
                      exiting={FadeOut.duration(80)}
                    >
                      <FieldRow
                        inputRef={emailRef}
                        label={t('signIn.email')}
                        icon={Mail}
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        keyboardType="email-address"
                        textContentType="emailAddress"
                        placeholder={t('signIn.emailPlaceholder')}
                        returnKeyType="next"
                        submitBehavior="submit"
                        onSubmitEditing={() =>
                          passwordRef.current?.focus()
                        }
                        {...focusProps('email')}
                      />
                    </Animated.View>
                  )}

                  <Hairline />

                  <FieldRow
                    inputRef={passwordRef}
                    label={t('signIn.password')}
                    icon={LockKeyhole}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    autoComplete="password"
                    textContentType="password"
                    placeholder={t('signIn.passwordPlaceholder')}
                    returnKeyType="go"
                    onSubmitEditing={submit}
                    {...focusProps('password')}
                    trailing={
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t(
                          showPassword
                            ? 'signIn.hidePassword'
                            : 'signIn.showPassword'
                        )}
                        hitSlop={12}
                        onPress={() =>
                          setShowPassword((value) => !value)
                        }
                        className="size-10 items-center justify-center rounded-xl active:bg-muted"
                      >
                        <Icon
                          as={showPassword ? EyeOff : Eye}
                          size={19}
                          className="text-muted-foreground"
                        />
                      </Pressable>
                    }
                  />
                </Animated.View>

                {/* Error */}
                {error && (
                  <Animated.View
                    entering={FadeIn.duration(180)}
                    accessibilityRole="alert"
                    className="flex-row items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/5 p-3"
                  >
                    <Icon
                      as={ShieldCheck}
                      size={17}
                      className="mt-0.5 text-destructive"
                    />
                    <Text
                      className={cn(
                        'flex-1 text-sm text-destructive',
                        km && 'leading-6'
                      )}
                    >
                      {error}
                    </Text>
                  </Animated.View>
                )}

                {/* Submit */}
                <View className="gap-4 pt-1">
                  <ActionButton
                    text={t('signIn.submit')}
                    busy={busy}
                    disabled={!canSubmit}
                    onPress={submit}
                  />

                  <Pressable
                    accessibilityRole="button"
                    className="items-center py-1"
                    onPress={() => {
                      // Existing forgot-password flow can be connected here.
                    }}
                  >
                    <Text
                      className={cn(
                        'text-[13px] font-medium text-muted-foreground',
                        km && 'leading-6'
                      )}
                    >
                      {t('signIn.forgot')}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </Animated.View>

            {/* Flexible space */}
            <View className="min-h-10 flex-1" />

            {/* Trust information */}
            <View className="flex-row items-center justify-center gap-2 py-7">
              <Icon
                as={ShieldCheck}
                size={15}
                className="text-muted-foreground"
              />
              <Text className="text-xs text-muted-foreground">
                {t('signIn.secure')}
              </Text>
              <View className="size-1 rounded-full bg-border" />
              <Text className="text-xs text-muted-foreground">
                {Constants.expoConfig?.version
                  ? `v${Constants.expoConfig.version}`
                  : 'CoreOS'}
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// --------------------------------------------------
// LOGIN MODE
// --------------------------------------------------

function ModeButton({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      className={cn(
        'min-h-11 flex-1 flex-row items-center justify-center gap-2 rounded-lg px-3',
        active ? 'bg-foreground' : 'active:bg-muted'
      )}
    >
      <Icon
        as={icon}
        size={16}
        className={
          active
            ? 'text-background'
            : 'text-muted-foreground'
        }
      />
      <Text
        className={cn(
          'text-[13px] font-semibold',
          active
            ? 'text-background'
            : 'text-muted-foreground'
        )}
      >
        {label}
      </Text>
      {active && (
        <Icon
          as={Check}
          size={13}
          className="text-background"
        />
      )}
    </Pressable>
  );
}

// --------------------------------------------------
// INPUT ROW
// --------------------------------------------------

type FieldRowProps = Omit<
  React.ComponentProps<typeof Input>,
  'ref' | 'onFocus' | 'onBlur'
> & {
  label: string;
  icon: LucideIcon;
  focused: boolean;
  onFocus: () => void;
  onBlur: () => void;
  inputRef: React.RefObject<TextInputInstance | null>;
  trailing?: React.ReactNode;
};

function FieldRow({
  label,
  icon,
  focused,
  onFocus,
  onBlur,
  inputRef,
  trailing,
  ...input
}: FieldRowProps) {
  const km = useLang() === 'km';
  const colors = useColors();

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessible={false}
      className="min-h-[76px] flex-row items-center gap-3 px-4 py-2"
    >
      <View
        className={cn(
          'size-10 items-center justify-center rounded-xl',
          focused ? 'bg-primary/10' : 'bg-muted'
        )}
      >
        <Icon
          as={icon}
          size={18}
          className={
            focused
              ? 'text-primary'
              : 'text-muted-foreground'
          }
        />
      </View>

      <View className="min-w-0 flex-1 gap-0.5">
        <Text
          className={cn(
            'text-xs font-semibold',
            km ? 'leading-5' : 'leading-4',
            focused
              ? 'text-primary'
              : 'text-muted-foreground'
          )}
        >
          {label}
        </Text>

        <Input
          {...input}
          ref={inputRef}
          accessibilityLabel={label}
          onFocus={onFocus}
          onBlur={onBlur}
          className={cn(
            'w-full rounded-none border-0 bg-transparent px-0 py-0 text-[15px] shadow-none outline-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent',
            km ? 'h-9 leading-6' : 'h-8'
          )}
          underlineColorAndroid="transparent"
          selectionColor={colors.primary}
          cursorColor={colors.primary}
        />
      </View>

      {trailing}
    </Pressable>
  );
}

function Hairline() {
  return (
    <View className="ml-[68px] h-px bg-border" />
  );
}
