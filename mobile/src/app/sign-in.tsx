// Sign in. Staff use company code + employee ID; admins use their email (same as the web app).
// Look: espresso + gold. Dark coffee gradient header with gold kbach pattern and flower,
// then a clean form with underlined fields and a gold button.
import { StatusBar } from 'expo-status-bar';
import { Building2, Eye, EyeOff, IdCard, LockKeyhole, Mail, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInLeft, FadeInRight, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EspressoHeader } from '@/components/brand/espresso-header';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { ApiError } from '@/lib/api';
import { CREAM, ESPRESSO_TOP, GOLD, GOLD_KBACH, GOLD_TEXT } from '@/lib/brand';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

type Mode = 'staff' | 'email';

export default function SignIn() {
  const { signIn } = useSession();
  const [mode, setMode] = useState<Mode>('staff');
  const [company, setCompany] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = password.length > 0 && (mode === 'staff' ? !!company && !!employeeId : !!email) && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(mode === 'staff' ? { company: company.trim(), employee_id: employeeId.trim(), password } : { email: email.trim(), password });
    } catch (err) {
      // The server's message is already in plain words (and in the app's language).
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    // Only the bottom edge is padded: the espresso header runs up behind the status bar.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <StatusBar style="light" />
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerClassName="flex-grow" keyboardShouldPersistTaps="handled">
          <WaveHeader />

          <View className="flex-1 gap-6 px-7 pb-6">
            <View className="gap-2">
              <Text className="text-3xl font-bold text-foreground">Sign in</Text>
              <View className="h-1 w-12 rounded-full" style={{ backgroundColor: GOLD }} />
            </View>

            <ModeSwitch mode={mode} onChange={setMode} />

            <View className="gap-5">
              {/* A new `key` makes React swap the block: the old one plays `exiting`, the new one
                  `entering`. Fields slide in from the side of the button you tapped. */}
              {mode === 'staff' ? (
                <Animated.View key="staff" entering={FadeInLeft.delay(80).duration(260)} exiting={FadeOut.duration(80)} style={{ gap: 20 }}>
                  <LineField label="Company code" icon={Building2} value={company} onChangeText={setCompany} autoCapitalize="none" autoCorrect={false} placeholder="e.g. roumdoul" />
                  <LineField label="Employee ID" icon={IdCard} value={employeeId} onChangeText={setEmployeeId} autoCapitalize="characters" autoCorrect={false} placeholder="e.g. E-001" />
                </Animated.View>
              ) : (
                <Animated.View key="email" entering={FadeInRight.delay(80).duration(260)} exiting={FadeOut.duration(80)}>
                  <LineField label="Email" icon={Mail} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" placeholder="you@company.com" />
                </Animated.View>
              )}
              {/* Glides up or down when the form above changes height, instead of jumping. */}
              <Animated.View layout={LinearTransition.duration(220)}>
              <LineField
                label="Password"
                icon={LockKeyhole}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoComplete="password"
                textContentType="password"
                placeholder="Enter your password"
                onSubmitEditing={submit}
                returnKeyType="go"
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    hitSlop={10}
                    onPress={() => setShowPassword((v) => !v)}>
                    <Icon as={showPassword ? EyeOff : Eye} size={18} className="text-muted-foreground" />
                  </Pressable>
                }
              />
              </Animated.View>
            </View>

            {error && (
              <View accessibilityRole="alert" className="rounded-lg bg-destructive/10 px-3 py-2">
                <Text className="text-sm text-destructive">{error}</Text>
              </View>
            )}

            {/* Pushes the button towards the bottom on tall phones, like the design. */}
            <View className="flex-1" />

            <Button size="lg" disabled={!canSubmit} onPress={submit} className="h-12 rounded-xl" style={{ backgroundColor: GOLD }}>
              {busy && <ActivityIndicator color={ESPRESSO_TOP} />}
              <Text className="font-semibold" style={{ color: ESPRESSO_TOP }}>Sign in</Text>
            </Button>
            <Text variant="muted" className="text-center text-xs">
              Forgot your password? Ask your HR or manager.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// The shared espresso header, with the app name on it.
function WaveHeader() {
  return (
    <EspressoHeader height={300}>
      <View className="flex-row items-center gap-3 px-7">
        <View className="size-11 items-center justify-center rounded-xl border" style={{ borderColor: `${GOLD}66`, backgroundColor: `${GOLD}1F` }}>
          <Icon as={Building2} size={22} color={GOLD_KBACH} />
        </View>
        <View>
          <Text className="text-lg font-bold" style={{ color: CREAM }}>Business OS</Text>
          <Text className="text-xs" style={{ color: `${CREAM}B3` }}>Check in, send requests, see your payslips.</Text>
        </View>
      </View>
    </EspressoHeader>
  );
}

// Employee ID / Email switch: one track with a gold pill that springs to the chosen side.
// The pill's position is a shared value, so the animation runs smoothly on the UI thread
// without re-rendering the screen every frame. `.set()`/`.get()` instead of `.value` keeps the
// React Compiler lint rule happy (it can't tell a shared value from normal React state).
function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  const [halfWidth, setHalfWidth] = useState(0);
  const x = useSharedValue(0);
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  const choose = (m: Mode) => {
    onChange(m);
    x.set(withSpring(m === 'email' ? halfWidth : 0, { damping: 18, stiffness: 180 }));
  };

  return (
    <View
      className="h-11 flex-row rounded-full bg-muted p-1"
      // Measure the track once it is drawn: the pill is half of it (minus the 4px padding each side).
      onLayout={(e) => {
        const half = (e.nativeEvent.layout.width - 8) / 2;
        setHalfWidth(half);
        x.set(mode === 'email' ? half : 0);
      }}>
      {halfWidth > 0 && (
        // Plain `style`, not `className`: NativeWind doesn't style Reanimated's Animated.View,
        // so classes like `absolute` and `rounded-full` would be silently ignored.
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 4,
              bottom: 4,
              left: 4,
              width: halfWidth,
              borderRadius: 999,
              backgroundColor: `${GOLD}33`,
              borderWidth: 1,
              borderColor: `${GOLD}66`,
            },
            pillStyle,
          ]}
        />
      )}
      {(['staff', 'email'] as const).map((m) => {
        const active = mode === m;
        return (
          <Pressable
            key={m}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => choose(m)}
            className="flex-1 flex-row items-center justify-center gap-2">
            <Icon as={m === 'staff' ? IdCard : Mail} size={15} className={active ? undefined : 'text-muted-foreground'} color={active ? GOLD_TEXT : undefined} />
            <Text className={cn('text-sm font-medium', !active && 'text-muted-foreground')} style={active ? { color: GOLD_TEXT } : undefined}>
              {m === 'staff' ? 'Employee ID' : 'Email'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type LineFieldProps = Omit<React.ComponentProps<typeof Input>, 'ref'> & {
  label: string;
  icon: LucideIcon;
  trailing?: React.ReactNode;
};

// Label on top, then icon | input on one line over a thin, quiet underline.
// No box or ring when tapped: only the icon turns gold to show where you are typing.
function LineField({ label, icon, trailing, onFocus, onBlur, ...input }: LineFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View className="gap-1">
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
      <View className="flex-row items-center gap-2 border-b border-border">
        <Icon as={icon} size={16} className={focused ? undefined : 'text-muted-foreground'} color={focused ? GOLD_TEXT : undefined} />
        <View className="h-4 w-px bg-border" />
        <Input
          {...input}
          accessibilityLabel={label}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          // The shared Input draws a ring and border on focus (web) — switch both off here.
          className="h-11 flex-1 rounded-none border-0 bg-transparent px-0 shadow-none outline-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
          // Android: no coloured line or highlight under the text.
          underlineColorAndroid="transparent"
          selectionColor={GOLD}
          cursorColor={GOLD_TEXT}
        />
        {trailing}
      </View>
    </View>
  );
}
