// Home's today card: hours worked (live while checked in), the scan button, and one cell per
// expected scan. On the brand's espresso and gold kbach.
import { router } from 'expo-router';
import { ScanLine } from 'lucide-react-native';
import { View } from 'react-native';

import type { WalletCard } from '@/components/app/card-wallet';
import { HAS_BLUR } from '@/components/app/glass';
import { Skeleton } from '@/components/app/states';
import { EspressoKbach } from '@/components/brand/espresso-kbach';
import { CardButton, CardFacts, CardFigure } from '@/components/home/card-parts';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useNow } from '@/hooks/use-now';
import type { AttendanceToday, TodaySlot } from '@/lib/api';
import { ESPRESSO_TOP, GOLD_KBACH } from '@/lib/brand';
import { useLang, useT } from '@/lib/i18n';
import { clock, formatMinutes, hoursMinutes, minutesBetween } from '@/lib/time';

const INK = '#FBF3E6';
const SOFT_INK = '#D9C3A5';
// The card is dark in both themes, so its status colours are always the bright ones.
const GREEN = '#6EE7B7';
const AMBER = '#FCD34D';
const RED = '#FCA5A5';

export function useTodayCard(today: AttendanceToday | null, error: string | null): WalletCard {
  const t = useT();
  const lang = useLang();
  // Every 15 s is plenty for a timer that shows minutes, and easy on the battery.
  const now = useNow(15000);

  const look = {
    key: 'today',
    rgb: '31,20,16',
    ink: INK,
    softInk: SOFT_INK,
    art: <EspressoKbach pattern={0.22} opacity={HAS_BLUR ? 0.9 : 1} />,
  };
  const scanButton = (text: string, params?: { type: 'in' | 'out'; expected?: string }) => (
    <CardButton
      text={text}
      onPress={() => router.push(params ? { pathname: '/scan', params } : '/scan')}
      background={GOLD_KBACH}
      ink={ESPRESSO_TOP}
      icon={<Icon as={ScanLine} size={18} strokeWidth={2.2} color={ESPRESSO_TOP} />}
    />
  );

  if (!today) {
    return {
      ...look,
      title: t('home.today'),
      hint: '',
      body: error ? (
        // The day couldn't load, but scanning still works: never block a check-in.
        <View className="flex-1 items-start justify-center gap-3">
          <Text className="text-[15px]" style={{ color: INK }}>
            {t('home.loadFailed')}
          </Text>
          {scanButton(t('home.scan'))}
        </View>
      ) : (
        <View className="flex-1 justify-center gap-4">
          <Skeleton width={130} height={44} />
          <Skeleton height={8} />
          <Skeleton width={180} height={30} />
        </View>
      ),
    };
  }

  const scanned = today.slots.filter((slot) => slot.actual_at);
  const last = scanned.at(-1) ?? null;
  const next = today.next;
  const isIn = last?.type === 'in';
  const work = workedSoFar(today.slots, now);
  // While checked in, count live from the scans; otherwise trust the server's figure.
  const worked = work.running ? work.minutes : (today.day?.worked_minutes ?? work.minutes);
  const scheduled = today.day?.scheduled_minutes ?? 0;
  const lateSlot = scanned.find((slot) => slot.late_minutes > 0);
  const slotName = (type: 'in' | 'out') => t(type === 'in' ? 'home.checkIn' : 'home.checkOut');
  const of = scheduled > 0 ? t('home.of', { time: formatMinutes(scheduled, lang) }) : '';

  const title =
    today.kind !== 'work' && !last
      ? (today.label ?? t('home.noWork'))
      : last
        ? `${t(isIn ? 'home.checkedIn' : 'home.checkedOut')} ${t('home.atTime', { time: clock(last.actual_at) })}`
        : t('home.notCheckedIn');

  return {
    ...look,
    title,
    hint: `${hoursMinutes(worked)} ${of}`.trim(),
    badge:
      scanned.length > 0 ? (
        <Text className="text-[13px] font-semibold" style={{ color: lateSlot ? AMBER : GREEN }} numberOfLines={1}>
          {lateSlot ? t('common.minLate', { n: lateSlot.late_minutes }) : t('common.onTime')}
        </Text>
      ) : undefined,
    body: (
      <>
        <CardFigure
          value={hoursMinutes(worked)}
          note={of || undefined}
          ink={INK}
          softInk={SOFT_INK}
          // What's due decides the words: "Check in" / "Check out". With nothing due (all done, or
          // the slots already missed) it still opens the scanner for an extra scan.
          action={
            today.auto
              ? undefined
              : scanButton(next ? slotName(next.type) : t('home.scan'), {
                  type: next?.type ?? (isIn ? 'out' : 'in'),
                  ...(next ? { expected: clock(next.expected_at) } : {}),
                })
          }
        />
        {/* A day off has no hours to fill. */}
        {scheduled > 0 && (
          <View className="h-2 overflow-hidden rounded-full" style={{ backgroundColor: 'rgba(251,243,230,0.16)' }}>
            <View className="h-2 rounded-full" style={{ width: `${Math.min(100, (worked / scheduled) * 100)}%`, backgroundColor: GOLD_KBACH }} />
          </View>
        )}
        {today.auto || today.slots.length === 0 ? (
          <Text className="text-[13px]" style={{ color: SOFT_INK }} numberOfLines={2}>
            {today.auto ? t('home.auto') : (today.schedule ?? t('home.noWork'))}
          </Text>
        ) : (
          <CardFacts
            ink={INK}
            softInk={SOFT_INK}
            facts={today.slots.map((slot) => {
              const missed = !slot.actual_at && slot.status === 'missing';
              return {
                key: slot.sequence,
                label: `${t(slot.type === 'in' ? 'home.in' : 'home.out')} · ${clock(slot.expected_at)}`,
                value: missed ? t('home.missed') : clock(slot.actual_at),
                colour: missed ? RED : slot.late_minutes > 0 || slot.early_minutes > 0 ? AMBER : undefined,
              };
            })}
          />
        )}
      </>
    ),
  };
}

/**
 * Minutes worked so far from today's scans: each IN up to its OUT, and an IN still open counts
 * up to now. `running` = checked in at the moment.
 */
function workedSoFar(slots: TodaySlot[], now: Date): { minutes: number; running: boolean } {
  let minutes = 0;
  let openIn: string | null = null;
  for (const slot of slots) {
    if (!slot.actual_at) continue;
    if (slot.type === 'in') openIn = slot.actual_at;
    else if (openIn) {
      minutes += minutesBetween(openIn, new Date(slot.actual_at));
      openIn = null;
    }
  }
  if (openIn) minutes += minutesBetween(openIn, now);
  return { minutes, running: openIn !== null };
}
