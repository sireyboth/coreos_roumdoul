// Late / early: ask before you arrive late or leave early (approved design "2. Late / early").
// The server checks the day, counts the minutes and knows how many you may ask for in a month
// (POST /requests/preview); this screen only asks. Once sent, it is on the Leave tab with your
// other requests.
import { router } from 'expo-router';
import { Clock3, Paperclip } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AttachmentRow } from '@/components/app/attachment-row';
import { DateSheet } from '@/components/app/date-sheet';
import { FieldLabel, FormScreen } from '@/components/app/form-screen';
import { Glass, useGlass } from '@/components/app/glass';
import { GlassChip } from '@/components/app/glass-chip';
import { usePhotoSource } from '@/components/app/photo-source';
import { ReasonBox } from '@/components/app/reason-box';
import { RequestSent } from '@/components/app/request-sent';
import { Segmented } from '@/components/app/segmented';
import { Skeleton } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { TimeStepper } from '@/components/app/time-stepper';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useCalendar } from '@/hooks/use-calendar';
import { clearCache } from '@/hooks/use-load';
import { usePreview } from '@/hooks/use-preview';
import { api, ApiError, type CalendarDay, type EmployeeRequest, type LateEarlyInput, type LateEarlyPreview, type PickedFile } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { requestAmount, requestTitle } from '@/lib/day';
import { useLang, useT, type TFunction } from '@/lib/i18n';
import { goBack } from '@/lib/nav';
import { addDays, clockOf, dateRange, minutesOf, monthOf, shortDate, todayYmd } from '@/lib/time';
import { cn } from '@/lib/utils';

type Kind = LateEarlyInput['kind'];

const STEP = 15;
/** The time the form opens with: this many minutes after the start, or before the end. */
const USUAL_GAP = 60;
/** With a higher monthly limit than this, dots stop being easy to count. */
const MAX_DOTS = 6;

/** Asks the server about the form's key: "kind|date|time". */
function checkLateEarly(key: string) {
  const [kind, date, time] = key.split('|');
  return api.requests.previewLateEarly({ kind: kind as Kind, date, time });
}

/** The work day as minutes from its midnight; an end past midnight is over 1440. */
function shiftOf(day: CalendarDay | undefined) {
  const slots = day?.schedule?.slots ?? [];
  if (slots.length === 0) return null;
  const last = slots[slots.length - 1];
  return { start: minutesOf(slots[0].time), end: minutesOf(last.time) + (last.next_day ? 1440 : 0) };
}

export default function LateEarly() {
  const palette = useTone();
  const glass = useGlass();
  const t = useT();
  const lang = useLang();
  const photoSource = usePhotoSource();

  const [kind, setKind] = useState<Kind>('late');
  const [chosen, setChosen] = useState<string | null>(null);
  // The time picked for each kind; none = the usual gap.
  const [picked, setPicked] = useState<Partial<Record<Kind, number>>>({});
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [month, setMonth] = useState(() => monthOf(todayYmd()));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ request: EmployeeRequest; reason: string; file: PickedFile | null } | null>(null);

  const today = todayYmd();
  const tomorrow = addDays(today, 1);
  const calendar = useCalendar([monthOf(today), monthOf(tomorrow), monthOf(chosen ?? today)]);

  // Opens on today, or on tomorrow when today's work is already over.
  const now = new Date();
  const todayShift = shiftOf(calendar.days.get(today));
  const todayOver = !!todayShift && now.getHours() * 60 + now.getMinutes() >= todayShift.end;
  const date = chosen ?? (todayOver ? tomorrow : today);
  const shift = shiftOf(calendar.days.get(date));

  const limits = shift && { min: shift.start + STEP, max: shift.end - STEP };
  const usual = shift && (kind === 'late' ? shift.start + USUAL_GAP : shift.end - USUAL_GAP);
  const minutes = limits && usual ? Math.max(limits.min, Math.min(limits.max, picked[kind] ?? usual)) : null;

  const { preview, checking, failed } = usePreview(minutes === null ? null : `${kind}|${date}|${clockOf(minutes)}`, checkLateEarly);
  const problems = failed ? [t('common.couldntLoad')] : problemsOf(preview, t);

  const pickDate = (ymd: string) => {
    setChosen(ymd);
    setPicked({}); // another day may have other hours
    setError(null);
  };

  const pickPhoto = async () => {
    const asset = await photoSource.pick({ quality: 0.7 });
    if (asset) setFile({ uri: asset.uri, name: asset.fileName ?? 'document.jpg', type: asset.mimeType ?? 'image/jpeg' });
  };

  const send = async () => {
    if (minutes === null) return;
    if (!reason.trim()) return setError(t('lateEarly.needReason'));
    setSending(true);
    setError(null);
    try {
      const request = await api.requests.createLateEarly({ kind, date, time: clockOf(minutes), reason: reason.trim() }, file);
      clearCache('requests');
      setSent({ request, reason: reason.trim(), file });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.somethingWrong'));
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    const { request } = sent;
    return (
      <RequestSent
        name={requestTitle(request, lang, t)}
        dates={dateRange(request.start_date, request.end_date, lang)}
        tone="amber"
        icon={Clock3}
        status={request.status}
        waitingOn={request.waiting_on?.name}
        rows={[
          ...(request.details
            ? [{ label: t(request.details.kind === 'late' ? 'lateEarly.arriveAt' : 'lateEarly.leaveAt'), value: `${request.details.time} (${requestAmount(request, t)})` }]
            : []),
          { label: t('request.reason'), value: sent.reason },
          ...(sent.file ? [{ label: t('newLeave.document'), value: sent.file.name, icon: Paperclip }] : []),
        ]}
        onDone={() => goBack('/')}
        onView={() => router.replace({ pathname: '/request/[id]', params: { id: String(request.id) } })}
      />
    );
  }

  const otherDay = date !== today && date !== tomorrow;

  return (
    <>
      <FormScreen
        title={t('lateEarly.title')}
        subtitle={t('lateEarly.subtitle')}
        error={error}
        sending={sending}
        disabled={!preview || checking || problems.length > 0}
        onSend={send}>
        <Segmented
          glass
          options={[
            { value: 'late', label: t('lateEarly.arriveLate') },
            { value: 'early', label: t('lateEarly.leaveEarly') },
          ]}
          value={kind}
          onChange={(value) => {
            setKind(value);
            setError(null);
          }}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-4" contentContainerClassName="gap-2 px-4">
          <GlassChip text={t('common.today')} on={date === today} onPress={() => pickDate(today)} />
          <GlassChip text={t('newLeave.tomorrow')} on={date === tomorrow} onPress={() => pickDate(tomorrow)} />
          <GlassChip
            text={otherDay ? shortDate(date, lang) : t('lateEarly.anotherDay')}
            on={otherDay}
            onPress={() => {
              setMonth(monthOf(date));
              setSheetOpen(true);
            }}
          />
        </ScrollView>

        {calendar.loading ? (
          <Skeleton height={196} radius={26} />
        ) : (
          <Glass radius={26} style={{ padding: 18, gap: 12 }}>
            {shift && limits && minutes !== null ? (
              <>
                <TimeStepper
                  label={t(kind === 'late' ? 'lateEarly.arriveAt' : 'lateEarly.leaveAt')}
                  minutes={minutes}
                  step={STEP}
                  {...limits}
                  onChange={(value) => {
                    setPicked((all) => ({ ...all, [kind]: value }));
                    setError(null);
                  }}
                />
                <ShiftBar {...shift} minutes={minutes} kind={kind} />
                {problems.length === 0 && (
                  <Text className="text-center text-base font-semibold text-foreground" style={{ opacity: preview ? 1 : 0.5 }}>
                    {preview ? t(kind === 'late' ? 'common.minLate' : 'common.minEarly', { n: preview.minutes }) : t('lateEarly.checking')}
                    {preview?.expected && (
                      <Text className="text-base font-normal" style={{ color: glass.muted }}>
                        {`  ${t(kind === 'late' ? 'lateEarly.usualStart' : 'lateEarly.usualEnd', { time: preview.expected })}`}
                      </Text>
                    )}
                  </Text>
                )}
              </>
            ) : (
              <Text className="py-4 text-center text-[15px] text-foreground">{calendar.error ?? t('lateEarly.noWork')}</Text>
            )}
            {problems.map((problem) => (
              <Text key={problem} accessibilityRole="alert" className="text-center text-sm" style={{ color: palette.red }}>
                {problem}
              </Text>
            ))}
          </Glass>
        )}

        <MonthlyUse preview={preview} />

        <FieldLabel text={t('fixScan.why')} />
        <ReasonBox
          value={reason}
          onChange={(text) => {
            setReason(text);
            setError(null);
          }}
          placeholder={t('lateEarly.whyPlaceholder')}
          suggestions={[t('lateEarly.whyDoctor'), t('lateEarly.whyFamily'), t('lateEarly.whyTraffic'), t('lateEarly.whyPersonal')]}
        />

        {file ? (
          <AttachmentRow file={file} onOpen={pickPhoto} onRemove={() => setFile(null)} />
        ) : (
          <Tap onPress={pickPhoto} scaleTo={0.98}>
            <Glass radius={25} style={{ height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Icon as={Paperclip} size={17} className="text-foreground" />
              <Text className="text-sm font-semibold text-foreground">{t('lateEarly.addPhoto')}</Text>
            </Glass>
          </Tap>
        )}
      </FormScreen>

      <DateSheet
        open={sheetOpen}
        month={month}
        onMonth={setMonth}
        start={date}
        end={date}
        onPick={(ymd) => {
          pickDate(ymd);
          setSheetOpen(false);
        }}
        // Past days stay open, like on the web: asking afterwards is allowed, and the manager decides.
        doneText={t('common.close')}
        hint={t('fixScan.pickDay')}
        onClose={() => setSheetOpen(false)}
      />
      {photoSource.sheet}
    </>
  );
}

/** What would stop it being sent. The monthly limit is said in the app's language; the rest is the server's text. */
function problemsOf(preview: LateEarlyPreview | null, t: TFunction): string[] {
  if (!preview) return [];
  const { start_date: aboutDay, ...others } = preview.problems;
  const limitReached = preview.monthly_limit !== null && preview.used_this_month >= preview.monthly_limit;
  const day = limitReached ? t('lateEarly.limitReached', { n: preview.monthly_limit ?? 0 }) : aboutDay;
  return [...(day ? [day] : []), ...Object.values(others)];
}

/** The work day as a bar, with the part you would miss filled in. */
function ShiftBar({ start, end, minutes, kind }: { start: number; end: number; minutes: number; kind: Kind }) {
  const palette = useTone();
  const glass = useGlass();
  const missed = ((kind === 'late' ? minutes - start : end - minutes) / (end - start)) * 100;
  return (
    <View className="gap-1">
      <View aria-hidden className={cn('h-3 flex-row overflow-hidden rounded-full', kind === 'early' && 'justify-end')} style={{ backgroundColor: glass.chip }}>
        <View className="rounded-full" style={{ width: `${missed}%`, backgroundColor: palette.amber }} />
      </View>
      <View className="flex-row justify-between">
        {[start, end].map((time) => (
          <Text key={time} className="text-xs" style={{ color: glass.muted, fontVariant: ['tabular-nums'] }}>
            {clockOf(time)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** "1 of 3 used this month", when the company sets a limit: a dot each, this one paler. */
function MonthlyUse({ preview }: { preview: LateEarlyPreview | null }) {
  const t = useT();
  const glass = useGlass();
  const palette = useTone();
  // No `expected` means the server stopped at a problem with the day, before counting.
  if (!preview || preview.monthly_limit === null || preview.expected === null) return null;
  const { used_this_month: used, monthly_limit: limit } = preview;
  return (
    <Glass radius={22} style={{ paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View className="flex-1">
        <Text className="text-[15px] font-semibold text-foreground">{t('lateEarly.used', { used, limit })}</Text>
        {used < limit && (
          <Text className="text-[13px]" style={{ color: glass.muted }}>
            {t('lateEarly.thisOne', { n: used + 1 })}
          </Text>
        )}
      </View>
      {limit <= MAX_DOTS && (
        <View aria-hidden className="flex-row gap-1.5">
          {Array.from({ length: limit }, (_, i) => (
            <View key={i} className="size-3 rounded-full" style={{ backgroundColor: i < used ? palette.amber : i === used ? `${palette.amber}66` : glass.chip }} />
          ))}
        </View>
      )}
    </Glass>
  );
}
