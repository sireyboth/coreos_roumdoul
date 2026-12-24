// Fix a scan: ask the manager to add a scan you forgot (approved design "1. Fix a scan").
// The server says which days have a missed scan and which scan it was; you set the time you
// really came or left, say why, and send. The day changes only after a manager approves.
// Your latest asks are listed below, with their answers.
import { useLocalSearchParams } from 'expo-router';
import { ScanLine } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { DateSheet } from '@/components/app/date-sheet';
import { FieldLabel, FormScreen } from '@/components/app/form-screen';
import { Glass, useGlass } from '@/components/app/glass';
import { Dot, Pill } from '@/components/app/pill';
import { ReasonBox } from '@/components/app/reason-box';
import { RequestSent } from '@/components/app/request-sent';
import { ErrorState, Skeleton } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { TimeStepper } from '@/components/app/time-stepper';
import { Text } from '@/components/ui/text';
import { clearCache, useLoad } from '@/hooks/use-load';
import { api, ApiError, type AttendanceCorrection, type AttendanceDay, type ScanType } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { confirm } from '@/lib/confirm';
import { STATUS_TONE } from '@/lib/day';
import { useLang, useT, type TFunction } from '@/lib/i18n';
import { goBack } from '@/lib/nav';
import { useSession } from '@/lib/session';
import { addDays, addMonths, clock, clockOf, dateRange, localClock, minutesOf, monthOf, shortDate, todayYmd } from '@/lib/time';
import { cn } from '@/lib/utils';

const STEP = 5;
const DAY = 1440;
/** More missed days than this: the rest are picked from the calendar. */
const MAX_TILES = 4;
const MAX_REQUESTS = 5;

/** One scan the day should have: on record, still to come, or missed (then `minutes` is what to add). */
type Slot = { type: ScanType; state: 'recorded' | 'later' | 'missed'; minutes: number };

const isMissed = (day: AttendanceDay) => day.exceptions.some((code) => code === 'missing_in' || code === 'missing_out' || code === 'absent');

/** Minutes from midnight of `date`: a night shift's OUT at 06:00 the next morning is 1800. */
const minutesFrom = (date: string, iso: string) => minutesOf(clock(iso)) + (iso.slice(0, 10) > date ? DAY : 0);

function slotsOf(date: string, day: AttendanceDay | undefined): Slot[] {
  if (day && day.slots.length > 0) {
    return day.slots.map((slot) => ({
      type: slot.type,
      state: slot.actual_at ? 'recorded' : slot.status === 'pending' ? 'later' : 'missed',
      minutes: minutesFrom(date, slot.actual_at ?? slot.expected_at),
    }));
  }
  // Nothing was planned (a day off you worked): one IN and one OUT, less what is on record.
  return (['in', 'out'] as const).map((type) => {
    const scan = day?.scans.find((item) => item.role === type);
    return { type, state: scan ? 'recorded' : 'missed', minutes: scan ? minutesFrom(date, scan.at) : type === 'in' ? 8 * 60 : 17 * 60 };
  });
}

export default function FixScan() {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const palette = useTone();
  const { me } = useSession();
  const employeeId = me?.employee?.id ?? 0;

  const today = todayYmd();
  // This month and last: older months are usually closed for payroll.
  const from = `${addMonths(monthOf(today), -1)}-01`;
  const days = useLoad(useCallback(() => api.attendance.days(employeeId, from, today), [employeeId, from, today]), 'missed-days');
  const corrections = useLoad(useCallback(() => api.corrections.mine(employeeId, from), [employeeId, from]), 'corrections');

  // My attendance opens this screen on the day that was tapped.
  const params = useLocalSearchParams<{ date?: string }>();
  const [chosen, setChosen] = useState<string | null>(() => (params.date && params.date >= from && params.date <= today ? params.date : null));
  const [slotIndex, setSlotIndex] = useState<number | null>(null);
  // What was changed on the chosen day, by slot: another time, or left out.
  const [times, setTimes] = useState<Record<number, number>>({});
  const [leftOut, setLeftOut] = useState<number[]>([]);
  const [reason, setReason] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [month, setMonth] = useState(() => monthOf(today));
  const [sending, setSending] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ correction: AttendanceCorrection; date: string; scans: { type: ScanType; time: string }[]; reason: string } | null>(null);

  // Both lists: without your requests, a day you already asked for would show as still to fix.
  const loading = days.loading || corrections.loading;
  const pending = new Set((corrections.data ?? []).filter((item) => item.status === 'pending').map((item) => item.date.slice(0, 10)));
  const byDate = new Map((days.data ?? []).map((day) => [day.date, day]));
  // Newest first; a day already asked for waits for its answer instead.
  const missed = [...byDate.values()].filter((day) => isMissed(day) && !pending.has(day.date)).sort((a, b) => b.date.localeCompare(a.date));

  const date = chosen ?? missed[0]?.date ?? null;
  const tiles = missed.slice(0, MAX_TILES).map((day) => day.date);
  // Picked from the calendar: show it with the others.
  if (date && !tiles.includes(date)) tiles.unshift(date);

  const slots = (date ? slotsOf(date, byDate.get(date)) : []).map((slot, i) => ({ ...slot, minutes: times[i] ?? slot.minutes, leftOut: leftOut.includes(i) }));
  const toAdd = slots.flatMap((slot, i) => (slot.state === 'missed' && !slot.leftOut ? [i] : []));
  const missedCount = slots.filter((slot) => slot.state === 'missed').length;
  const active = slotIndex !== null && toAdd.includes(slotIndex) ? slotIndex : (toAdd[0] ?? null);
  const current = active === null ? null : slots[active];
  const nightShift = slots.some((slot) => slot.minutes >= DAY);

  const now = new Date();
  const inFuture = date === today && toAdd.some((i) => slots[i].minutes > now.getHours() * 60 + now.getMinutes());

  const pickDay = (ymd: string) => {
    setChosen(ymd);
    setSlotIndex(null);
    setTimes({});
    setLeftOut([]);
    setError(null);
  };

  const send = async () => {
    if (!date || toAdd.length === 0) return;
    if (!reason.trim()) return setError(t('fixScan.needReason'));
    if (inFuture) return setError(t('fixScan.future'));
    setSending(true);
    setError(null);
    try {
      const scans = toAdd.map((i) => slots[i]);
      const correction = await api.corrections.create({
        employee_id: employeeId,
        date,
        reason: reason.trim(),
        scans: scans.map((slot) => `${slot.minutes >= DAY ? addDays(date, 1) : date}T${clockOf(slot.minutes)}`),
        scan_types: scans.map((slot) => slot.type),
      });
      clearCache('corrections');
      setSent({ correction, date, scans: scans.map((slot) => ({ type: slot.type, time: clockOf(slot.minutes) })), reason: reason.trim() });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.somethingWrong'));
    } finally {
      setSending(false);
    }
  };

  const cancel = (id: number) =>
    confirm({ title: t('request.cancelTitle'), text: t('request.cancelText'), yes: t('request.cancel'), no: t('request.keep') }, () => {
      setError(null);
      setCancellingId(id);
      api.corrections
        .cancel(id)
        .then(
          () => {
            // Show it at once; the fresh list follows quietly.
            corrections.setData((all) => all && all.map((item) => (item.id === id ? { ...item, status: 'cancelled' } : item)));
            corrections.reload();
          },
          (err: unknown) => setError(err instanceof ApiError ? err.message : t('common.somethingWrong')),
        )
        .finally(() => setCancellingId(null));
    });

  if (sent) {
    return (
      <RequestSent
        name={t('fixScan.title')}
        dates={dateRange(sent.date, sent.date, lang)}
        tone="accent"
        icon={ScanLine}
        // A new correction always starts waiting; the server's answer doesn't repeat it.
        status={sent.correction.status ?? 'pending'}
        rows={[
          // Two check-ins on a split shift need different labels, so number them.
          ...sent.scans.map((scan, i) => ({ label: sent.scans.length > 2 ? `${i + 1}. ${scanName(scan.type, t)}` : scanName(scan.type, t), value: scan.time })),
          { label: t('request.reason'), value: sent.reason },
        ]}
        onDone={() => goBack('/')}
      />
    );
  }

  return (
    <FormScreen
      title={t('fixScan.title')}
      subtitle={t('fixScan.subtitle')}
      error={error}
      sending={sending}
      disabled={toAdd.length === 0 || loading}
      onSend={send}>
      {loading ? (
        <>
          <Skeleton height={84} radius={22} />
          <Skeleton height={190} radius={26} />
        </>
      ) : days.error && !days.data ? (
        <Glass radius={26}>
          <ErrorState message={days.error} onRetry={days.reload} />
        </Glass>
      ) : (
        <>
          <FieldLabel text={t('fixScan.whichDay')} note={missed.length > 0 ? t(missed.length === 1 ? 'fixScan.needOne' : 'fixScan.needMany', { n: missed.length }) : undefined} />
          {tiles.length > 0 ? (
            <View className="flex-row flex-wrap justify-between gap-y-2.5">
              {tiles.map((ymd) => (
                <DayTile key={ymd} date={ymd} day={byDate.get(ymd)} chosen={ymd === date} onPress={() => pickDay(ymd)} />
              ))}
            </View>
          ) : (
            <Glass radius={22} style={{ paddingHorizontal: 18, paddingVertical: 16 }}>
              <Text className="text-[15px] font-semibold text-foreground">{t('fixScan.allGood')}</Text>
              <Text className="mt-0.5 text-[13px]" style={{ color: glass.muted }}>
                {t('fixScan.allGoodText')}
              </Text>
            </Glass>
          )}
          <Pressable accessibilityRole="button" onPress={() => setSheetOpen(true)} hitSlop={8} className="-mt-1 self-start px-1.5 py-1 active:opacity-60">
            <Text className="text-sm font-semibold text-primary">{t('fixScan.anotherDay')}</Text>
          </Pressable>

          {date && (
            <>
              {pending.has(date) && (
                <Text className="px-1.5 text-[13px]" style={{ color: palette.amber }}>
                  {t('fixScan.alreadyAsked')}
                </Text>
              )}
              <Glass radius={26} style={{ padding: 18, gap: 14 }}>
                {current && active !== null ? (
                  <TimeStepper
                    label={t(current.type === 'in' ? 'fixScan.inAt' : 'fixScan.outAt')}
                    minutes={current.minutes}
                    step={STEP}
                    min={0}
                    max={(nightShift ? 2 * DAY : DAY) - STEP}
                    onChange={(minutes) => setTimes((all) => ({ ...all, [active]: minutes }))}
                  />
                ) : (
                  <Text className="py-3 text-center text-[15px] text-foreground">{t(missedCount > 0 ? 'fixScan.chooseOne' : 'fixScan.nothingMissing')}</Text>
                )}
                {current && current.minutes >= DAY && (
                  <Text className="-mt-2 text-center text-[13px]" style={{ color: glass.muted }}>
                    {t('fixScan.nextMorning')}
                  </Text>
                )}
                {/* Missed more than one, but only some of them really happened. */}
                {active !== null && missedCount > 1 && (
                  <Pressable accessibilityRole="button" onPress={() => setLeftOut((all) => [...all, active])} hitSlop={8} className="-mt-1 self-center active:opacity-60">
                    <Text className="text-[13px] font-semibold text-primary">{t('fixScan.leaveOut')}</Text>
                  </Pressable>
                )}

                <View className="flex-row flex-wrap gap-y-3 border-t pt-3.5" style={{ borderColor: glass.border }}>
                  {slots.map((slot, i) => (
                    <SlotCell
                      key={i}
                      slot={slot}
                      chosen={i === active}
                      onPress={() => {
                        setLeftOut((all) => all.filter((index) => index !== i));
                        setSlotIndex(i);
                      }}
                    />
                  ))}
                </View>
              </Glass>

              <FieldLabel text={t('fixScan.why')} />
              <ReasonBox
                value={reason}
                onChange={(text) => {
                  setReason(text);
                  setError(null);
                }}
                placeholder={t('fixScan.whyPlaceholder')}
                suggestions={[t('fixScan.whyForgot'), t('fixScan.whyBattery'), t('fixScan.whyQr'), t('fixScan.whyOutside')]}
              />
            </>
          )}
        </>
      )}

      {(corrections.data ?? []).length > 0 && (
        <>
          <View className="h-1" />
          <FieldLabel text={t('fixScan.yourRequests')} />
          {[...(corrections.data ?? [])]
            .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.id - a.id)
            .slice(0, MAX_REQUESTS)
            .map((item) => (
              <CorrectionCard key={item.id} correction={item} cancelling={item.id === cancellingId} locked={cancellingId !== null} onCancel={() => cancel(item.id)} />
            ))}
        </>
      )}

      <DateSheet
        open={sheetOpen}
        month={month}
        onMonth={setMonth}
        start={date}
        end={date}
        onPick={(ymd) => {
          pickDay(ymd);
          setSheetOpen(false);
        }}
        isDisabled={(ymd) => ymd < from || ymd > today}
        doneText={t('common.close')}
        hint={t('fixScan.pickDay')}
        onClose={() => setSheetOpen(false)}
      />
    </FormScreen>
  );
}

const scanName = (type: ScanType | null, t: TFunction) => t(type === 'in' ? 'home.checkIn' : type === 'out' ? 'home.checkOut' : 'home.scan');

/** A day to choose: its date, and what is missing. */
function DayTile({ date, day, chosen, onPress }: { date: string; day?: AttendanceDay; chosen: boolean; onPress: () => void }) {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const missing = day && isMissed(day) ? day.slots.filter((slot) => slot.status === 'missing') : [];
  const what =
    missing.length === 0
      ? t('fixScan.chosenDay')
      : day?.scans.length === 0
        ? t('fixScan.noScans')
        : missing.length > 1
          ? t('fixScan.scansMissing', { n: missing.length })
          : t(missing[0].type === 'in' ? 'fixScan.noIn' : 'fixScan.noOut');
  return (
    <Tap onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: chosen }} style={{ width: '48.5%' }}>
      <Glass radius={22}>
        <View className={cn('h-[78px] justify-center gap-1 rounded-[22px] border-2 px-3.5', chosen ? 'border-foreground' : 'border-transparent')}>
          <Text className="text-base font-bold text-foreground" numberOfLines={1}>
            {shortDate(date, lang)}
          </Text>
          <View className="flex-row items-center gap-1.5">
            <Dot tone={missing.length > 0 ? 'red' : 'gray'} size={7} />
            <Text className="flex-1 text-[13px]" style={{ color: glass.muted }} numberOfLines={1}>
              {what}
            </Text>
          </View>
        </View>
      </Glass>
    </Tap>
  );
}

/** One scan of the day under the big time: on record, or to add (tap to set its time). */
function SlotCell({ slot, chosen, onPress }: { slot: Slot & { leftOut: boolean }; chosen: boolean; onPress: () => void }) {
  const t = useT();
  const glass = useGlass();
  const missed = slot.state === 'missed';
  const note = slot.state === 'recorded' ? 'fixScan.onRecord' : slot.state === 'later' ? 'fixScan.notYet' : slot.leftOut ? 'fixScan.leftOut' : 'fixScan.toAdd';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: chosen, disabled: !missed }} disabled={!missed} onPress={onPress} className="w-1/2 active:opacity-60">
      <Text className="text-xs" style={{ color: glass.muted }}>
        {scanName(slot.type, t)}
      </Text>
      <Text
        className={cn('text-lg font-bold', chosen ? 'text-primary' : 'text-foreground', slot.leftOut && 'line-through')}
        style={{ fontVariant: ['tabular-nums'], opacity: missed && !slot.leftOut ? 1 : 0.6 }}>
        {clockOf(slot.minutes)}
      </Text>
      <Text className="text-xs" style={{ color: glass.muted }}>
        {t(note)}
      </Text>
    </Pressable>
  );
}

type CorrectionCardProps = {
  correction: AttendanceCorrection;
  /** This one is being cancelled now. */
  cancelling: boolean;
  /** One cancel at a time: another card's is still running. */
  locked: boolean;
  onCancel: () => void;
};

/** One of your latest asks: the day, the times, its answer, and Cancel while it waits. */
function CorrectionCard({ correction, cancelling, locked, onCancel }: CorrectionCardProps) {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const palette = useTone();
  return (
    <Glass radius={22} style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 4 }}>
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-[15px] font-semibold text-foreground" numberOfLines={1}>
          {shortDate(correction.date.slice(0, 10), lang)}
        </Text>
        <Pill text={t(`leave.status.${correction.status}`)} tone={STATUS_TONE[correction.status]} />
      </View>
      <Text className="text-[13px]" style={{ color: glass.muted }}>
        {correction.requested_scan_list.map((scan) => `${scanName(scan.type, t)} ${localClock(scan.at)}`).join(', ')}
      </Text>
      {correction.review_notes && (
        <Text className="text-[13px] text-foreground">
          {`${correction.reviewed_by ? `${correction.reviewed_by.name}: ` : ''}${correction.review_notes}`}
        </Text>
      )}
      {correction.status === 'pending' && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: locked, busy: cancelling }}
          disabled={locked}
          onPress={onCancel}
          hitSlop={8}
          className="flex-row items-center gap-2 self-start pt-1 active:opacity-60">
          {cancelling && <ActivityIndicator size="small" color={palette.red} />}
          <Text className="text-[13px] font-semibold text-destructive">{t('request.cancel')}</Text>
        </Pressable>
      )}
    </Glass>
  );
}
