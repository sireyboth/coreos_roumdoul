// Change password: the current one, then the new one twice. The server checks the rules
// (length, current password right) and answers in the app's language.
import { Check, Eye, EyeOff, KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/app/action-button';
import { KeyboardView } from '@/components/app/keyboard-view';
import { ScreenHeader } from '@/components/app/screen-header';
import { SurfaceCard } from '@/components/app/surface-card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { goBack } from '@/lib/nav';
import { api, ApiError } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { useT } from '@/lib/i18n';

export default function ChangePassword() {
  const palette = useTone();
  const t = useT();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const mismatch = confirm.length > 0 && next !== confirm;
  const canSave = current.length > 0 && next.length >= 8 && next === confirm && !busy;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    setError(null);
    try {
      await api.profile.updatePassword({ current_password: current, password: next, password_confirmation: confirm });
      setDone(true);
    } catch (err) {
      // A 422 names the field; its first message is the clearest thing to show.
      const first = err instanceof ApiError ? Object.values(err.errors ?? {})[0]?.[0] : undefined;
      setError(first ?? (err instanceof ApiError ? err.message : t('common.somethingWrong')));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
        <View className="flex-1 items-center justify-center gap-5 px-8">
          <Animated.View entering={ZoomIn.duration(250)}>
            <View className="size-24 items-center justify-center rounded-full" style={{ backgroundColor: `${palette.green}1A` }}>
              <Icon as={Check} size={44} color={palette.green} strokeWidth={2.5} />
            </View>
          </Animated.View>
          <Animated.View entering={FadeIn.duration(200)}>
            <Text className="text-2xl font-bold text-foreground">{t('password.saved')}</Text>
          </Animated.View>
        </View>
        <View className="px-5 pb-4">
          <ActionButton text={t('common.done')} onPress={() => goBack('/profile')} />
        </View>
      </SafeAreaView>
    );
  }

  const eye = (
    <Pressable accessibilityRole="button" onPress={() => setShow((v) => !v)} hitSlop={10}>
      <Icon as={show ? EyeOff : Eye} size={18} className="text-muted-foreground" />
    </Pressable>
  );

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <KeyboardView>
        <ScrollView contentContainerClassName="pb-8" keyboardShouldPersistTaps="handled">
          <ScreenHeader title={t('password.title')} />
          <View className="gap-4 px-5">
            <SurfaceCard className="gap-4">
              <Field label={t('password.current')} value={current} onChange={setCurrent} secure={!show} trailing={eye} autoComplete="current-password" />
              <Field label={t('password.new')} value={next} onChange={setNext} secure={!show} autoComplete="new-password" hint={t('password.hint')} />
              <Field label={t('password.confirm')} value={confirm} onChange={setConfirm} secure={!show} autoComplete="new-password" error={mismatch ? t('password.mismatch') : null} />
            </SurfaceCard>

            {error && (
              <View accessibilityRole="alert" className="rounded-2xl bg-destructive/10 px-4 py-3">
                <Text className="text-sm text-destructive">{error}</Text>
              </View>
            )}

            <ActionButton text={t('password.save')} icon={KeyRound} busy={busy} disabled={!canSave} onPress={save} />
          </View>
        </ScrollView>
      </KeyboardView>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChange,
  secure,
  trailing,
  hint,
  error,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  secure: boolean;
  trailing?: React.ReactNode;
  hint?: string;
  error?: string | null;
  autoComplete: 'current-password' | 'new-password';
}) {
  const palette = useTone();
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
      <View className="h-12 flex-row items-center gap-2 rounded-xl border border-border bg-background px-3">
        <TextInput
          value={value}
          onChangeText={onChange}
          secureTextEntry={secure}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          accessibilityLabel={label}
          className="h-12 flex-1 text-base text-foreground"
          selectionColor={palette.accent}
        />
        {trailing}
      </View>
      {error ? <Text className="text-xs text-destructive">{error}</Text> : hint ? <Text className="text-xs text-muted-foreground">{hint}</Text> : null}
    </View>
  );
}
