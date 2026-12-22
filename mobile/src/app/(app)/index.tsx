// Home: greeting on the espresso header, then today's attendance card, then the services.
// Same idea as the web app's phone home (frontend/src/app/dashboard/home/page.tsx).
import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CalendarCheck2, FileText, LogOut, QrCode, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EspressoHeader } from '@/components/brand/espresso-header';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api, ApiError, type AttendanceToday } from '@/lib/api';
import { CREAM, ESPRESSO_TOP, GOLD, GOLD_KBACH, GOLD_TEXT, KBACH_FLOWER } from '@/lib/brand';
import { useSession } from '@/lib/session';
import { clock, formatMinutes, shortDate } from '@/lib/time';
import { cn } from '@/lib/utils';

/** The modules the app will grow into. `soon` until each one is built. */
const SERVICES: { icon: LucideIcon; title: string; href?: Href }[] = [
  { icon: CalendarCheck2, title: 'Attendance', href: '/attendance' },
  { icon: FileText, title: 'Requests' },
  { icon: Wallet, title: 'Payslips' },
  { icon: UserRound, title: 'Profile' },
];

export default function Home() {
  const { me, signOut } = useSession();
  // Bumped by pull-to-refresh: TodayCard sees a new number and loads again.
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  // useCallback keeps this the same function between renders. A new one each time would make
  // TodayCard's `load` change, re-run its effect, and fetch again in an endless loop.
  const stopRefreshing = useCallback(() => setRefreshing(false), []);

  if (!me) return null;
  const name = me.employee?.name ?? me.user.name;

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <StatusBar style="light" />
      <ScrollView
        contentContainerClassName="pb-8"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={GOLD}
            colors={[GOLD]}
            onRefresh={() => {
              setRefreshing(true);
              setRefreshKey((k) => k + 1);
            }}
          />
        }>
        <EspressoHeader height={170}>
          <View className="flex-row items-center gap-3 px-6">
            <View className="flex-1">
              <Text className="text-sm" style={{ color: `${CREAM}B3` }}>{greeting()},</Text>
              <Text className="text-2xl font-bold" numberOfLines={1} style={{ color: CREAM }}>{name}</Text>
              {me.company && <Text className="text-xs" numberOfLines={1} style={{ color: `${CREAM}99` }}>{me.company.name}</Text>}
            </View>
            <View className="size-12 items-center justify-center rounded-full border" style={{ borderColor: `${GOLD}80`, backgroundColor: `${GOLD}26` }}>
              <Text className="text-base font-semibold" style={{ color: GOLD_KBACH }}>{initials(name)}</Text>
            </View>
          </View>
        </EspressoHeader>

        {/* -mt pulls the card up so it overlaps the wave a little. */}
        <View className="-mt-16 gap-6 px-5">
          {me.employee ? (
            <TodayCard refreshKey={refreshKey} onLoaded={stopRefreshing} />
          ) : (
            // Owners/admins without an employee record have no attendance of their own.
            <SurfaceCard>
              <Text className="font-semibold text-foreground">No attendance for this account</Text>
              <Text variant="muted" className="mt-1 text-sm">This account isn&apos;t linked to an employee, so there&apos;s no schedule to show.</Text>
            </SurfaceCard>
          )}

          <View className="gap-3">
            <Text className="text-base font-semibold text-foreground">Services</Text>
            <View className="flex-row flex-wrap gap-3">
              {SERVICES.map((s) => (
                <ServiceTile key={s.title} {...s} />
              ))}
            </View>
          </View>

          <Pressable accessibilityRole="button" onPress={signOut} className="flex-row items-center justify-center gap-2 py-2">
            <Icon as={LogOut} size={16} className="text-muted-foreground" />
            <Text variant="muted">Sign out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Solid content card with the kbach flower faint in the bottom-right corner. */
function SurfaceCard({ children }: { children: React.ReactNode }) {
  return (
    <View className="overflow-hidden rounded-[26px] border border-border bg-card p-5 shadow-lg shadow-black/10">
      <Image
        source={KBACH_FLOWER}
        resizeMode="contain"
        className="absolute"
        style={{ width: 220, height: 205, right: -100, bottom: -95, tintColor: GOLD, opacity: 0.18 }}
      />
      {children}
    </View>
  );
}

/**
 * Today's shift: what you did last, what's next, and one bar per expected scan.
 * Loads when it first shows and again whenever `refreshKey` changes (pull to refresh).
 */
function TodayCard({ refreshKey, onLoaded }: { refreshKey: number; onLoaded: () => void }) {
  const [today, setToday] = useState<AttendanceToday | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // `cancelled` guards against a late answer: if the card is gone (or a newer load started)
    // before the server replies, that old reply is ignored instead of overwriting newer data.
    let cancelled = false;
    api.attendance
      .today()
      .then((data) => {
        if (cancelled) return;
        setToday(data);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not load today.');
      })
      .finally(() => {
        if (!cancelled) onLoaded();
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey, onLoaded]);

  const scanned = today?.slots.filter((s) => s.actual_at) ?? [];
  const last = scanned.at(-1) ?? null;
  const next = today?.next ?? null;
  const scanType = next?.type ?? (last?.type === 'in' ? 'out' : 'in');

  // Same wording rules as the web card.
  const headline = !today
    ? null
    : today.kind !== 'work' && !last
      ? (today.label ?? 'No work today')
      : last
        ? `${last.type === 'in' ? 'Checked in' : 'Checked out'} · ${clock(last.actual_at)}`
        : 'Not checked in yet';

  const detail = !today
    ? null
    : today.auto
      ? 'Your attendance is recorded automatically.'
      : next
        ? `Next: ${next.type === 'in' ? 'check in' : 'check out'} at ${clock(next.expected_at)}`
        : last
          ? 'All done for today.'
          : null;

  return (
    <SurfaceCard>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <Text className="text-xs font-semibold tracking-widest" style={{ color: GOLD_TEXT }}>
            TODAY{today ? ` · ${shortDate(today.date).toUpperCase()}` : ''}
          </Text>
          {today?.schedule && <Text variant="muted" className="mt-0.5 text-xs" numberOfLines={1}>{today.schedule}</Text>}
        </View>
      </View>

      {error ? (
        <Text className="mt-3 text-base font-semibold text-destructive">{error}</Text>
      ) : headline === null ? (
        <View className="mt-4 h-8 items-start justify-center">
          <ActivityIndicator color={GOLD} />
        </View>
      ) : (
        <View className="mt-3 flex-row items-center gap-2.5">
          {last && <View className={cn('size-3 rounded-full', last.type === 'in' ? 'bg-emerald-500' : 'bg-muted-foreground/50')} />}
          <Text className="flex-1 text-2xl font-semibold text-foreground" numberOfLines={1}>{headline}</Text>
        </View>
      )}
      {detail && <Text variant="muted" className="mt-1 text-sm">{detail}</Text>}

      {today && today.slots.length > 0 && (
        <View className="mt-4">
          {/* One bar per expected scan: gold = done, red = missed, grey = still to come. */}
          <View className="flex-row gap-1.5">
            {today.slots.map((slot) => (
              <View
                key={slot.sequence}
                className={cn('h-2 flex-1 rounded-full', !slot.actual_at && (slot.status === 'missing' ? 'bg-red-500/70' : 'bg-muted'))}
                style={slot.actual_at ? { backgroundColor: GOLD } : undefined}
              />
            ))}
          </View>
          <View className="mt-1.5 flex-row justify-between gap-3">
            <Text variant="muted" className="text-xs">{scanned.length} of {today.slots.length} scans</Text>
            {today.day && today.day.worked_minutes > 0 && <Text variant="muted" className="text-xs">Worked {formatMinutes(today.day.worked_minutes)}</Text>}
          </View>
        </View>
      )}

      {today && !today.auto && (
        // What's due decides the words: "Check in" / "Check out". With nothing due (all done, or
        // the slots already missed) it still opens the scanner for an extra scan.
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: '/scan',
              params: { type: scanType, ...(next ? { expected: clock(next.expected_at) } : {}) },
            })
          }
          className="mt-5 flex-row items-center justify-center gap-2 rounded-2xl active:opacity-80"
          // Height as a style: `h-14` was dropped on this Pressable in testing.
          style={{ height: 56, backgroundColor: GOLD }}>
          <Icon as={QrCode} size={20} color={ESPRESSO_TOP} />
          <Text className="text-base font-semibold" style={{ color: ESPRESSO_TOP }}>
            {next ? (next.type === 'in' ? 'Check in' : 'Check out') : 'Scan'}
          </Text>
        </Pressable>
      )}
    </SurfaceCard>
  );
}

/** Two tiles per row: soft gold icon box beside the title. No `href` = "Soon". */
function ServiceTile({ icon, title, href }: { icon: LucideIcon; title: string; href?: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!href}
      onPress={() => href && router.push(href)}
      // 47% + the 12px gap = two per row on any phone width.
      style={{ width: '47%', flexGrow: 1 }}
      className={cn('flex-row items-center gap-3 rounded-[20px] border border-border bg-card p-3 active:opacity-70', !href && 'opacity-60')}>
      <View className="size-11 items-center justify-center rounded-2xl" style={{ backgroundColor: `${GOLD}26` }}>
        <Icon as={icon} size={22} color={GOLD_TEXT} />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>{title}</Text>
        {!href && <Text className="text-[10px] uppercase tracking-wider text-muted-foreground">Soon</Text>}
      </View>
    </Pressable>
  );
}

/** By the phone's clock: before 12 morning, before 17 afternoon, then evening. */
function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}
