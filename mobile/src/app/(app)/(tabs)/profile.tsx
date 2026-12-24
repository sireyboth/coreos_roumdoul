// Profile: your photo as the cover (the brand's espresso look until you add one), who you are,
// your journey at the company and your awards. Language and light/dark are in the app's top
// bar; the gear opens the rest of the settings (notifications, password, sign out) in a sheet.
// With payroll on, a switch under the cover changes to My pay (components/profile/my-pay.tsx).
//
// Data: /me (name, photo, company), /profile/employee (job, branch, manager, start date,
// probation), /leave-balances (annual leave left) and the monthly ranking (awards). The last
// two only load when the company has attendance, and any of them may fail without breaking
// the page: that part is just left out.
import Constants from 'expo-constants';
import * as ImageManipulator from 'expo-image-manipulator';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Award, Bell, Building2, Camera, Check, ChevronRight, KeyRound, LogOut, Mail, Phone, Settings, Sparkles, Star, UserCheck, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, Pressable, RefreshControl, ScrollView, View, type GestureResponderEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ActionButton } from '@/components/app/action-button';
import { Avatar, initials } from '@/components/app/avatar';
import { BottomSheet } from '@/components/app/bottom-sheet';
import { usePhotoSource } from '@/components/app/photo-source';
import { HeaderButton, SafeTop } from '@/components/app/screen-header';
import { Segmented } from '@/components/app/segmented';
import { Skeleton } from '@/components/app/states';
import { Divider, SurfaceCard } from '@/components/app/surface-card';
import { useTabBarSpace } from '@/components/app/tab-bar';
import { Tap } from '@/components/app/tap';
import { EspressoKbach } from '@/components/brand/espresso-kbach';
import { MyPay } from '@/components/profile/my-pay';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { clearCache, useLoad, useReloadOnFocus } from '@/hooks/use-load';
import { api, ApiError, MAX_PHOTO_BYTES, photoUrl, type MeResponse, type MyEmployee, type MyRanking } from '@/lib/api';
import { hasAssistant } from '@/lib/assistant';
import { GOLD_KBACH, KBACH_FLOWER, useTone } from '@/lib/brand';
import { useLang, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { addMonths, fullDate, monthLabel, monthOf, todayYmd } from '@/lib/time';
import { cn } from '@/lib/utils';

const COVER_HEIGHT = 420;
/** Awards look back over the last finished months. */
const AWARD_MONTHS = 3;
/** Photos are shrunk to this width before upload: sharp on a phone, far under the 2 MB limit. */
const PHOTO_WIDTH = 1080;

type ProfileAward = { key: string; kind: 'rank' | 'perfect'; rank?: number; month: string };

type ProfileData = {
  employee: MyEmployee | null;
  leaveLeft: number | null;
  /** Last month's ranking (the stat), then the months before it (awards). */
  rankings: MyRanking[];
};

/** The company has no payroll, or this account no employee record: nothing to ask the server for. */
const noPay = async () => null;

export default function Profile() {
  const bottomSpace = useTabBarSpace();
  const t = useT();
  const colors = useColors();
  const { me, signOut, refreshMe } = useSession();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const photoSource = usePhotoSource();

  const hasAttendance = me?.modules?.attendance !== false;
  const load = useCallback(() => loadProfile(hasAttendance), [hasAttendance]);
  const { data, loading, refreshing, refresh, setData } = useLoad(load, 'profile');

  const hasPay = me?.modules?.payroll === true && !!me.employee;
  const pay = useLoad(hasPay ? api.myPay.get : noPay, hasPay ? 'pay' : 'pay:none');
  useReloadOnFocus(pay.reload);

  // Home's pay card opens this page on My pay. `at` differs on every press, so pressing it again
  // works after switching back. Done while rendering, so the other tab never shows for a frame.
  const params = useLocalSearchParams<{ tab?: string; at?: string }>();
  const [tab, setTab] = useState<'about' | 'pay'>(params.tab === 'pay' ? 'pay' : 'about');
  const [openedAt, setOpenedAt] = useState(params.at);
  if (params.at !== openedAt) {
    setOpenedAt(params.at);
    if (params.tab === 'pay') setTab('pay');
  }
  const showPay = hasPay && tab === 'pay';

  if (!me) return null;

  const employee = data?.employee ?? null;
  const name = employee?.name ?? me.employee?.name ?? me.user.name;
  const photo = employee?.photo_url ?? me.employee?.photo_url ?? null;

  const changePhoto = async () => {
    // Camera or photo library: the sheet asks which. Square, so it fits the round photo too.
    const asset = await photoSource.pick({ allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (!asset) return;
    // Shrinking a big photo takes a moment too, so the spinner starts before it.
    setUploading(true);
    try {
      const picked = await shrinkPhoto(asset);
      if (picked === 'too-big') {
        showMessage(t('profile.photoTooBig'));
        return;
      }
      const { photo_url } = await api.profile.uploadPhoto(picked);
      // Show the new photo at once, then let /me catch up for the other screens.
      if (data?.employee) setData({ ...data, employee: { ...data.employee, photo_url } });
      clearCache('home');
      await refreshMe();
    } catch (err) {
      showMessage(err instanceof ApiError ? err.message : t('common.somethingWrong'));
    } finally {
      setUploading(false);
    }
  };

  // The server is told first, which can take a while on a slow connection.
  const leave = () => {
    setSigningOut(true);
    void signOut().finally(() => setSigningOut(false));
  };

  const confirmSignOut = () => {
    setSettingsOpen(false);
    // Alert has no buttons on the web preview: ask with the browser's own box there.
    if (Platform.OS === 'web') {
      if (window.confirm(`${t('profile.signOutTitle')}\n${t('profile.signOutText')}`)) leave();
      return;
    }
    Alert.alert(t('profile.signOutTitle'), t('profile.signOutText'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.signOut'), style: 'destructive', onPress: leave },
    ]);
  };

  const openFromSettings = (href: Href) => {
    setSettingsOpen(false);
    router.push(href);
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomSpace }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={showPay ? pay.refreshing : refreshing} onRefresh={showPay ? pay.refresh : refresh} />}>
        {showPay ? (
          <SmallHeader name={name} employee={employee} photo={photo} onOpenSettings={() => setSettingsOpen(true)} />
        ) : (
          <Cover
            me={me}
            name={name}
            employee={employee}
            photo={photo}
            loading={loading}
            uploading={uploading}
            onChangePhoto={employee || me.employee ? changePhoto : undefined}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {hasPay && (
          <View className="px-5 pb-5">
            <Segmented
              options={[
                { value: 'about', label: t('pay.aboutMe') },
                { value: 'pay', label: t('home.myPay') },
              ]}
              value={tab}
              onChange={setTab}
            />
          </View>
        )}

        {showPay && (
          <View className="px-5">
            <MyPay data={pay.data} error={pay.error} onRetry={pay.reload} />
          </View>
        )}
        <View className={cn('gap-6 px-5 pt-1', showPay && 'hidden')}>
          {loading && <AboutSkeleton />}
          {data && <Stats data={data} />}
          {employee && <Journey employee={employee} />}
          {data && hasAttendance && <Awards rankings={data.rankings} />}
          {!loading && <Contact me={me} employee={employee} />}
          {hasAssistant(me) && (
            <SurfaceCard className="p-0">
              <LinkRow icon={Sparkles} label={t('assistant.title')} onPress={() => router.push('/assistant')} />
            </SurfaceCard>
          )}
        </View>
      </ScrollView>

      <BottomSheet open={settingsOpen} onClose={() => setSettingsOpen(false)}>
        <Text className="px-1 pt-1 text-xl font-bold tracking-tight text-foreground">{t('profile.settings')}</Text>
        <View className="overflow-hidden rounded-2xl bg-background">
          <LinkRow icon={Bell} label={t('profile.notifications')} onPress={() => openFromSettings('/notifications')} />
          <Divider className="ml-[60px]" />
          <LinkRow icon={KeyRound} label={t('profile.password')} onPress={() => openFromSettings('/password')} />
        </View>
        <ActionButton text={t('profile.signOut')} icon={LogOut} onPress={confirmSignOut} variant="secondary" destructive />
        <Text className="pb-1 text-center text-xs text-muted-foreground">
          {`Business OS · ${t('profile.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}`}
        </Text>
      </BottomSheet>
      {photoSource.sheet}
      {signingOut && (
        <View accessible accessibilityLabel={t('common.loading')} className="absolute inset-0 items-center justify-center bg-background/80">
          <ActivityIndicator size="large" color={colors.foreground} />
        </View>
      )}
    </View>
  );
}

// --------------------------------------------------
// DATA
// --------------------------------------------------

async function loadProfile(hasAttendance: boolean): Promise<ProfileData> {
  // Owners and admins may have no employee record: the page still shows their name and settings.
  const employee = api.profile.employee().catch(() => null);
  if (!hasAttendance) return { employee: await employee, leaveLeft: null, rankings: [] };

  const leaveLeft = api.leave
    .balances()
    .then(({ balances }) => (balances.find((b) => b.leave_type.code === 'annual') ?? null)?.available ?? null)
    .catch(() => null);

  // Finished months only: last month first. A month that fails (no permission, too old) is skipped.
  const thisMonth = monthOf(todayYmd());
  const months = Array.from({ length: AWARD_MONTHS }, (_, i) => addMonths(thisMonth, -(i + 1)));
  const rankings = Promise.all(months.map((month) => api.attendance.ranking(month).catch(() => null))).then((list) =>
    list.filter((r): r is MyRanking => r !== null),
  );

  return { employee: await employee, leaveLeft: await leaveLeft, rankings: await rankings };
}

/**
 * Shrinks the picked photo and checks the size. The server takes 2 MB at most;
 * shrinking first means almost every phone photo fits, and anything still too big is refused
 * here with a clear message instead of a slow failed upload.
 */
async function shrinkPhoto(asset: { uri: string; width: number }): Promise<{ uri: string; name: string; type: string } | 'too-big'> {
  const context = ImageManipulator.ImageManipulator.manipulate(asset.uri);
  if (asset.width > PHOTO_WIDTH) context.resize({ width: PHOTO_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });

  const size = (await (await fetch(saved.uri)).blob()).size;
  if (size > MAX_PHOTO_BYTES) return 'too-big';
  return { uri: saved.uri, name: 'photo.jpg', type: 'image/jpeg' };
}

function showMessage(message: string) {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert(message);
}

/** "2y 9m" for the stat, "2 years 9 months" for the journey. Whole months since the start date. */
function tenure(hireDate: string | null, t: ReturnType<typeof useT>, long = false): string | null {
  if (!hireDate) return null;
  const today = todayYmd();
  let months = (Number(today.slice(0, 4)) - Number(hireDate.slice(0, 4))) * 12 + (Number(today.slice(5, 7)) - Number(hireDate.slice(5, 7)));
  if (Number(today.slice(8, 10)) < Number(hireDate.slice(8, 10))) months -= 1;
  months = Math.max(0, months);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return t(long ? 'profile.tenureLongMonths' : 'profile.tenureMonths', { m });
  return t(long ? 'profile.tenureLong' : 'profile.tenureYears', { y, m });
}

/** Top 3 finishes and perfect months (every scheduled day present and on time), newest first. */
function awardsFrom(rankings: MyRanking[]): ProfileAward[] {
  const awards: ProfileAward[] = [];
  for (const r of rankings) {
    if (!r.me) continue;
    if (r.me.rank <= 3) awards.push({ key: `rank-${r.month}`, kind: 'rank', rank: r.me.rank, month: r.month });
    const { scheduled_days, present_days, on_time_days } = r.me;
    if (scheduled_days > 0 && present_days === scheduled_days && on_time_days === present_days) {
      awards.push({ key: `perfect-${r.month}`, kind: 'perfect', month: r.month });
    }
  }
  return awards;
}

// --------------------------------------------------
// COVER
// --------------------------------------------------

function Cover({
  me,
  name,
  employee,
  photo,
  loading,
  uploading,
  onChangePhoto,
  onOpenSettings,
}: {
  me: MeResponse;
  name: string;
  employee: MyEmployee | null;
  photo: string | null;
  loading: boolean;
  uploading: boolean;
  onChangePhoto?: () => void;
  onOpenSettings: () => void;
}) {
  const t = useT();
  const colors = useColors();
  const src = photoUrl(photo);
  // A broken or expired link falls back to the initials, like Avatar does.
  const [failed, setFailed] = useState(false);
  const showPhoto = !!src && !failed;
  const chip = [employee?.job_title, employee?.branch].filter(Boolean).join(' · ');

  return (
    <View style={{ height: COVER_HEIGHT }}>
      {showPhoto ? (
        <Image source={{ uri: src }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" onError={() => setFailed(true)} />
      ) : (
        // No photo yet: the brand's espresso look (as in EspressoHeader): dark coffee gradient,
        // faint gold kbach pattern, the kbach flower in the corner, and the initials in gold.
        <View className="absolute inset-0 items-center justify-center">
          <EspressoKbach />
          {/* tintColor paints the flower gold. */}
          <Image
            source={KBACH_FLOWER}
            resizeMode="contain"
            // Flower is 889x829; pushed half off the corner so only part of it shows.
            style={{ position: 'absolute', width: 280, height: 261, top: -60, right: -110, tintColor: GOLD_KBACH, opacity: 0.3 }}
          />
          <Text className="font-bold" style={{ fontSize: 96, color: `${GOLD_KBACH}99`, marginBottom: 80 }}>
            {initials(name)}
          </Text>
        </View>
      )}

      {/* Dark at the very top so the buttons read; the photo fades into the page at the bottom. */}
      <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%">
        <Defs>
          <LinearGradient id="cover-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity={showPhoto ? 0.35 : 0} />
            <Stop offset="0.22" stopColor="#000000" stopOpacity={0} />
            <Stop offset="0.45" stopColor={colors.background} stopOpacity={0} />
            <Stop offset="0.78" stopColor={colors.background} stopOpacity={0.6} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#cover-fade)" />
      </Svg>

      <View className="flex-row items-center gap-2 px-4" style={{ paddingTop: 10 }}>
        {me.company && (
          <Text
            className="min-w-0 flex-1 text-[11px] font-extrabold uppercase tracking-[2px]"
            style={{ color: '#FFFFFF' }}
            numberOfLines={1}>
            {me.company.name}
          </Text>
        )}
        {!me.company && <View className="flex-1" />}
        {/* The cover is always dark now (a photo or the espresso look), so the top row is white. */}
        <GlassButton onPhoto label={t('profile.settings')} onPress={onOpenSettings}>
          <Icon as={Settings} size={18} color="#FFFFFF" />
        </GlassButton>
      </View>

      <View className="absolute bottom-5 left-5 right-5 flex-row items-end gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-[32px] font-extrabold leading-[36px] tracking-tight text-foreground" numberOfLines={2}>
            {name}
          </Text>
          {!!employee?.name_km && employee.name_km !== name && (
            <Text className="mt-1 text-[15px] text-muted-foreground" numberOfLines={1}>
              {employee.name_km}
            </Text>
          )}
          {loading && (
            <View className="mt-2.5">
              <Skeleton width={150} height={28} radius={14} />
            </View>
          )}
          {!!chip && (
            <View className="mt-2.5 self-start rounded-full bg-card px-3 py-1.5">
              <Text className="text-xs font-semibold text-foreground" numberOfLines={1}>
                {chip}
              </Text>
            </View>
          )}
        </View>
        {onChangePhoto && (
          <Tap onPress={onChangePhoto} disabled={uploading} accessibilityLabel={t('profile.changePhoto')} style={{ borderRadius: 22 }}>
            <View className="size-11 items-center justify-center rounded-full bg-foreground">
              {uploading ? <ActivityIndicator color={colors.background} /> : <Icon as={Camera} size={18} color={colors.background} />}
            </View>
          </Tap>
        )}
      </View>
    </View>
  );
}

/** On My pay the big cover would push the amounts off the screen: a small photo and name instead. */
function SmallHeader({ name, employee, photo, onOpenSettings }: { name: string; employee: MyEmployee | null; photo: string | null; onOpenSettings: () => void }) {
  const t = useT();
  const sub = [employee?.job_title, employee?.employee_code].filter(Boolean).join(' · ');
  return (
    <SafeTop>
      <View className="flex-row items-center gap-3">
        <Avatar name={name} photo={photo} size={52} color={GOLD_KBACH} />
        <View className="min-w-0 flex-1">
          <Text className="text-xl font-bold tracking-tight text-foreground" numberOfLines={1}>
            {name}
          </Text>
          {!!sub && (
            <Text className="text-[13px] text-muted-foreground" numberOfLines={1}>
              {sub}
            </Text>
          )}
        </View>
        <HeaderButton label={t('profile.settings')} onPress={onOpenSettings} icon={<Icon as={Settings} size={18} className="text-foreground" />} />
      </View>
    </SafeTop>
  );
}

/** A see-through round button that reads on a photo; on the plain tint it is a normal card button. */
function GlassButton({
  onPhoto,
  label,
  value,
  onPress,
  wide,
  children,
}: {
  onPhoto: boolean;
  label: string;
  value?: string;
  onPress: (event: GestureResponderEvent) => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={value ? { text: value } : undefined}
      hitSlop={4}
      onPress={onPress}
      className="h-10 items-center justify-center rounded-full border active:opacity-70"
      style={{
        minWidth: 40,
        paddingHorizontal: wide ? 14 : 0,
        backgroundColor: onPhoto ? 'rgba(0,0,0,0.25)' : colors.card,
        borderColor: onPhoto ? 'rgba(255,255,255,0.35)' : 'transparent',
      }}>
      {children}
    </Pressable>
  );
}

// --------------------------------------------------
// LOADING
// --------------------------------------------------

/** The page's shape while it loads: the stats, then the journey and the contact list. */
function AboutSkeleton() {
  return (
    <>
      <Skeleton height={76} radius={16} />
      {[170, 210].map((height) => (
        <View key={height} className="gap-2.5">
          <Skeleton width={120} height={18} />
          <Skeleton height={height} radius={16} />
        </View>
      ))}
    </>
  );
}

// --------------------------------------------------
// STATS
// --------------------------------------------------

function Stats({ data }: { data: ProfileData }) {
  const t = useT();
  const lang = useLang();
  const last = data.rankings[0];
  const lastMonthName = last ? monthLabel(last.month, lang).split(' ')[0]! : '';

  const items = [
    { value: tenure(data.employee?.hire_date ?? null, t), label: t('profile.withUs') },
    { value: data.leaveLeft === null ? null : t('common.days', { n: formatNumber(data.leaveLeft) }), label: t('profile.leaveLeft') },
    { value: last ? (last.me ? `#${last.me.rank}` : '–') : null, label: last ? t('profile.topIn', { month: lastMonthName }) : '' },
  ].filter((item): item is { value: string; label: string } => item.value !== null);

  if (items.length === 0) return null;
  return (
    <SurfaceCard className="flex-row px-1 py-3">
      {items.map((item, i) => (
        <View key={item.label} className="flex-1 items-center px-1" style={i > 0 ? { borderLeftWidth: 1, borderColor: 'rgba(127,127,127,0.18)' } : undefined}>
          {/* Same line height for "#1" as for the Khmer values beside it, so the row lines up. */}
          <Text className={cn('text-xl font-extrabold tracking-tight text-foreground', lang === 'km' && 'leading-8')} numberOfLines={1}>
            {item.value}
          </Text>
          <Text className="text-center text-[11px] font-medium text-muted-foreground" numberOfLines={1}>
            {item.label}
          </Text>
        </View>
      ))}
    </SurfaceCard>
  );
}

const formatNumber = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

// --------------------------------------------------
// JOURNEY
// --------------------------------------------------

// Three steps: joined, probation (passed, or still on it), and today.
function Journey({ employee }: { employee: MyEmployee }) {
  const t = useT();
  const lang = useLang();
  const tone = useTone();
  const { probation } = employee;
  const sinceText = tenure(employee.hire_date, t, true);

  return (
    <View className="gap-2.5">
      <SectionTitle text={t('profile.journey')} />
      <SurfaceCard className="gap-0 p-4">
        {employee.hire_date && <Step done title={t('profile.joined')} sub={fullDate(employee.hire_date, lang)} />}
        {probation.state === 'passed' && <Step done title={t('profile.passedProbation')} sub={probation.end_date ? fullDate(probation.end_date, lang) : undefined} />}
        {probation.state === 'on' && (
          <Step title={t('profile.onProbation')} sub={probation.end_date ? t('profile.probationEnds', { date: fullDate(probation.end_date, lang) }) : undefined} />
        )}
        <View className="flex-row gap-3.5">
          <View className="size-[22px] items-center justify-center rounded-full" style={{ backgroundColor: `${tone.accent}1F` }}>
            <View className="size-2.5 rounded-full" style={{ backgroundColor: tone.accent }} />
          </View>
          <View className="min-w-0 flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="text-[15px] font-bold text-foreground">{t('profile.ongoing')}</Text>
              <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: `${tone.accent}1F` }}>
                <Text className="text-[11px] font-bold" style={{ color: tone.accent }}>
                  {t('profile.now')}
                </Text>
              </View>
            </View>
            <Text className="text-[13px] text-muted-foreground">
              {[sinceText ? t('profile.ongoingText', { tenure: sinceText }) : null, employee.job_title].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
      </SurfaceCard>
    </View>
  );
}

/** One step with a line down to the next. Done steps are filled; an open one is a dashed ring. */
function Step({ done, title, sub }: { done?: boolean; title: string; sub?: string }) {
  const tone = useTone();
  return (
    <View className="flex-row gap-3.5 pb-[18px]">
      <View className="absolute bottom-0.5 left-[10px] top-6 w-0.5" style={{ backgroundColor: tone.accent }} />
      {done ? (
        <View className="size-[22px] items-center justify-center rounded-full" style={{ backgroundColor: tone.accent }}>
          <Icon as={Check} size={12} strokeWidth={3} color="#FFFFFF" />
        </View>
      ) : (
        <View className="size-[22px] rounded-full border-2 border-dashed bg-card" style={{ borderColor: tone.accent }} />
      )}
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-bold text-foreground">{title}</Text>
        {!!sub && <Text className="text-[13px] text-muted-foreground">{sub}</Text>}
      </View>
    </View>
  );
}

// --------------------------------------------------
// AWARDS
// --------------------------------------------------

// Medal colours: gold, silver, bronze for a rank; the accent for a perfect month. Single accents,
// so they may be solid.
const MEDAL = ['#D97706', '#71717A', '#B45309'];

function Awards({ rankings }: { rankings: MyRanking[] }) {
  const t = useT();
  const lang = useLang();
  const tone = useTone();
  const awards = awardsFrom(rankings);

  return (
    <View className="gap-2.5">
      <SectionTitle text={t('profile.awards')} />
      {awards.length === 0 ? (
        <SurfaceCard className="flex-row items-center gap-3">
          <View className="size-10 items-center justify-center rounded-full bg-muted">
            <Icon as={Award} size={18} className="text-muted-foreground" />
          </View>
          <Text className="min-w-0 flex-1 text-[13px] text-muted-foreground">{t('profile.noAwards')}</Text>
        </SurfaceCard>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerClassName="gap-2.5 px-5">
          {awards.map((award) => {
            const color = award.kind === 'rank' ? MEDAL[(award.rank ?? 1) - 1]! : tone.accent;
            return (
              <SurfaceCard key={award.key} className="w-[118px] items-center gap-2 px-3 py-3.5">
                <View className="size-[52px] items-center justify-center rounded-full" style={{ backgroundColor: color }}>
                  <Icon as={award.kind === 'rank' ? Award : Star} size={22} strokeWidth={2.2} color="#FFFFFF" />
                </View>
                <Text className="text-center text-[13px] font-bold text-foreground" numberOfLines={1}>
                  {award.kind === 'rank' ? t('profile.awardRank', { n: award.rank ?? 1 }) : t('profile.perfectMonth')}
                </Text>
                <Text className="-mt-1.5 text-center text-[11px] text-muted-foreground" numberOfLines={1}>
                  {monthLabel(award.month, lang)}
                </Text>
              </SurfaceCard>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

// --------------------------------------------------
// CONTACT
// --------------------------------------------------

function Contact({ me, employee }: { me: MeResponse; employee: MyEmployee | null }) {
  const t = useT();
  const rows = [
    { icon: Phone, label: t('profile.phone'), value: employee?.phone },
    { icon: Mail, label: t('profile.email'), value: me.user.email },
    { icon: UserCheck, label: t('profile.manager'), value: employee?.manager?.name },
    { icon: Building2, label: t('profile.department'), value: employee?.department },
  ].filter((row): row is { icon: LucideIcon; label: string; value: string } => !!row.value);

  if (rows.length === 0) return null;
  return (
    <View className="gap-2.5">
      <SectionTitle text={t('profile.contact')} />
      <SurfaceCard className="p-0">
        {rows.map((row, i) => (
          <View key={row.label}>
            {i > 0 && <Divider className="ml-[60px]" />}
            <View className="flex-row items-center gap-3 px-4 py-3">
              <IconBox icon={row.icon} />
              <Text className="text-[15px] text-foreground">{row.label}</Text>
              <Text className="min-w-0 flex-1 text-right text-[15px] text-muted-foreground" numberOfLines={1}>
                {row.value}
              </Text>
            </View>
          </View>
        ))}
      </SurfaceCard>
    </View>
  );
}

// --------------------------------------------------
// SMALL PIECES
// --------------------------------------------------

function SectionTitle({ text }: { text: string }) {
  return <Text className="px-0.5 text-[15px] font-semibold text-muted-foreground">{text}</Text>;
}

function IconBox({ icon }: { icon: LucideIcon }) {
  return (
    <View className="size-8 items-center justify-center rounded-lg bg-muted">
      <Icon as={icon} size={16} strokeWidth={1.9} className="text-foreground" />
    </View>
  );
}

function LinkRow({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} scaleTo={0.98}>
      <View className="flex-row items-center gap-3 px-4 py-3">
        <IconBox icon={icon} />
        <Text className="flex-1 text-[15px] text-foreground">{label}</Text>
        <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
      </View>
    </Tap>
  );
}
