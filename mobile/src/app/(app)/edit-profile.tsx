// Edit profile: your photo, nickname, phone and the email on your account (PUT /profile, the
// same endpoint as the website's profile page; the photo has its own upload). The rules live on
// the server: the email must be unused, and replacing an email you sign in with needs your
// current password. Your full name is on your employee record, which HR keeps, so it's shown
// here but not editable.
import { Camera, Check, UserRoundPen } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/app/action-button';
import { Avatar } from '@/components/app/avatar';
import { KeyboardView } from '@/components/app/keyboard-view';
import { ScreenHeader } from '@/components/app/screen-header';
import { SurfaceCard } from '@/components/app/surface-card';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useChangePhoto } from '@/hooks/use-change-photo';
import { clearCache, useLoad } from '@/hooks/use-load';
import { api, ApiError } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { khmerFamily } from '@/lib/fonts';
import { useLang, useT } from '@/lib/i18n';
import { goBack } from '@/lib/nav';
import { useSession } from '@/lib/session';

export default function EditProfile() {
  const palette = useTone();
  const t = useT();
  const { me, refreshMe } = useSession();
  const savedEmail = me?.user.email ?? '';
  const signsInWithId = !!me?.user.login_id;

  const photo = useChangePhoto();
  // The phone is on your employee record (GET /profile/employee), not in /me.
  const mine = useLoad(api.profile.employee, 'my-employee');
  const savedPhone = mine.data?.phone ?? '';
  // null = not touched yet: show the saved phone, which may still be loading.
  const [phoneTyped, setPhone] = useState<string | null>(null);
  const phone = phoneTyped ?? savedPhone;

  const [nickname, setNickname] = useState(me?.employee?.nickname ?? '');
  const [email, setEmail] = useState(savedEmail);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!me) return null;

  const trimmedEmail = email.trim();
  // Same rule as the server: only replacing an existing email asks for the password.
  const needsPassword = savedEmail !== '' && trimmedEmail !== savedEmail;
  const changed = nickname.trim() !== (me.employee?.nickname ?? '') || trimmedEmail !== savedEmail || phone.trim() !== savedPhone;
  // An email login can't be left without an email; a staff ID login can.
  const emailOk = signsInWithId ? true : trimmedEmail !== '';
  const canSave = changed && emailOk && (!needsPassword || password.length > 0) && !busy;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await api.profile.update({
        // Required by the endpoint; this screen doesn't change it.
        name: me.user.name,
        email: trimmedEmail || null,
        nickname: nickname.trim() || null,
        // Only once the saved phone is known: sending a blank before it loads would clear it.
        ...(mine.data ? { phone: phone.trim() || null } : {}),
        ...(needsPassword ? { current_password: password } : {}),
      });
      // Home, the profile cover and the greeting read the name from /me.
      await refreshMe();
      // The Profile tab's contact rows show the phone from here.
      clearCache('profile');
      clearCache('my-employee');
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.errors) {
        // Show each message under its own field; anything else above the button.
        const byField = Object.fromEntries(Object.entries(err.errors).map(([field, list]) => [field, list[0] ?? '']));
        setErrors(byField);
        if (!['email', 'nickname', 'phone', 'current_password'].some((field) => byField[field])) setError(err.message);
      } else {
        setError(err instanceof ApiError ? err.message : t('common.somethingWrong'));
      }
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
            <Text className="text-2xl font-bold text-foreground">{t('editProfile.saved')}</Text>
          </Animated.View>
        </View>
        <View className="px-5 pb-4">
          <ActionButton text={t('common.done')} onPress={() => goBack('/profile')} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <KeyboardView>
        <ScrollView contentContainerClassName="pb-8" keyboardShouldPersistTaps="handled">
          <ScreenHeader title={t('editProfile.title')} />
          <View className="gap-4 px-5">
            {/* The photo saves on its own, straight after it's picked, like on the Profile cover. */}
            <View className="items-center gap-2 py-1">
              <Tap onPress={photo.change} disabled={photo.uploading} accessibilityLabel={t('profile.changePhoto')} style={{ borderRadius: 999 }}>
                <View>
                  <Avatar name={me.employee?.name ?? me.user.name} photo={me.employee?.photo_url} size={96} />
                  <View
                    className="absolute -bottom-0.5 -right-0.5 size-9 items-center justify-center rounded-full border-[3px] border-background"
                    style={{ backgroundColor: palette.accent }}>
                    {photo.uploading ? <ActivityIndicator size="small" color="#fff" /> : <Icon as={Camera} size={16} color="#fff" />}
                  </View>
                </View>
              </Tap>
              <Tap onPress={photo.change} disabled={photo.uploading}>
                <Text className="text-sm font-semibold" style={{ color: palette.accent }}>
                  {t('profile.changePhoto')}
                </Text>
              </Tap>
            </View>

            <SurfaceCard className="gap-4">
              <View className="gap-1.5">
                <Text className="text-sm font-semibold text-foreground">{t('editProfile.name')}</Text>
                <View className="h-12 justify-center rounded-xl bg-muted px-3">
                  <Text className="text-base text-muted-foreground" numberOfLines={1}>
                    {me.employee?.name ?? me.user.name}
                  </Text>
                </View>
                <Text className="text-xs text-muted-foreground">{t('editProfile.nameHint')}</Text>
              </View>

              <Field
                label={t('editProfile.nickname')}
                value={nickname}
                onChange={setNickname}
                hint={t('editProfile.nicknameHint')}
                error={errors.nickname}
                maxLength={100}
                autoCapitalize="words"
              />

              <Field
                label={t('editProfile.phone')}
                value={phone}
                onChange={setPhone}
                hint={t('editProfile.phoneHint')}
                error={errors.phone}
                keyboardType="phone-pad"
                autoComplete="tel"
                maxLength={30}
              />

              <Field
                label={signsInWithId ? t('editProfile.emailOptional') : t('editProfile.email')}
                value={email}
                onChange={setEmail}
                hint={signsInWithId ? t('editProfile.signsInWithId', { id: me.user.login_id ?? '' }) : undefined}
                error={errors.email}
                keyboardType="email-address"
                autoComplete="email"
              />

              {needsPassword && (
                <Animated.View entering={FadeIn.duration(200)}>
                  <Field
                    label={t('editProfile.currentPassword')}
                    value={password}
                    onChange={setPassword}
                    hint={t('editProfile.passwordHint')}
                    error={errors.current_password}
                    secure
                    autoComplete="current-password"
                  />
                </Animated.View>
              )}
            </SurfaceCard>

            {error && (
              <View accessibilityRole="alert" className="rounded-2xl bg-destructive/10 px-4 py-3">
                <Text className="text-sm text-destructive">{error}</Text>
              </View>
            )}

            <ActionButton text={t('editProfile.save')} icon={UserRoundPen} busy={busy} disabled={!canSave} onPress={save} />
          </View>
        </ScrollView>
      </KeyboardView>
      {photo.sheet}
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChange,
  hint,
  error,
  secure,
  maxLength,
  keyboardType,
  autoComplete,
  autoCapitalize = 'none',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  secure?: boolean;
  maxLength?: number;
  keyboardType?: 'email-address' | 'phone-pad';
  autoComplete?: 'email' | 'tel' | 'current-password';
  autoCapitalize?: 'none' | 'words';
}) {
  const palette = useTone();
  const lang = useLang();
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        autoComplete={autoComplete}
        keyboardType={keyboardType}
        maxLength={maxLength}
        accessibilityLabel={label}
        className="h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground"
        // A nickname may be typed in Khmer.
        style={[error ? { borderColor: palette.red } : null, lang === 'km' && !secure && !keyboardType ? { fontFamily: khmerFamily(undefined) } : null]}
        selectionColor={palette.accent}
      />
      {error ? <Text className="text-xs text-destructive">{error}</Text> : hint ? <Text className="text-xs text-muted-foreground">{hint}</Text> : null}
    </View>
  );
}
