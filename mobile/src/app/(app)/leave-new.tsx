// Ask for leave: the type, the dates, half day if allowed, a reason and a photo of a document
// (needed for some types). While you fill it in, the server checks the dates
// (POST /requests/preview) and says how many days it takes and what's left after, so nothing
// surprises you after sending. The rules all live on the server; this screen only asks.
//
// Layout (approved design "Combined"): type tiles, a balance card, quick "When" chips with
// From/To that open a calendar sheet, reason next to a photo box, and a bar at the bottom
// with the summary and Send.
import { router } from 'expo-router';
import { CalendarDays, Check, FileText, ImagePlus, Send } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AttachmentRow } from '@/components/app/attachment-row';
import { DateSheet } from '@/components/app/date-sheet';
import { usePhotoSource } from '@/components/app/photo-source';
import { Pill } from '@/components/app/pill';
import { RequestSent } from '@/components/app/request-sent';
import { KeyboardView } from '@/components/app/keyboard-view';
import { ScreenHeader } from '@/components/app/screen-header';
import { Segmented } from '@/components/app/segmented';
import { ErrorState, Skeleton } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { clearCache, useLoad } from '@/hooks/use-load';
import { usePreview } from '@/hooks/use-preview';
import { khmerFamily } from '@/lib/fonts';
import { goBack } from '@/lib/nav';
import { api, ApiError, type DayPart, type EmployeeRequest, type LeaveBalance, type LeavePreview, type LeaveType, type PickedFile, usableOf } from '@/lib/api';
import { type Tone, useTone } from '@/lib/brand';
import { useLang, useT } from '@/lib/i18n';
import { addDays, dateRange, formatDays, monthOf, shortDate, startOfWeek, todayYmd, weekdayLong } from '@/lib/time';
import { cn } from '@/lib/utils';

/** Each leave type gets its own colour, in the order the company lists them. */
const TYPE_TONES: Tone[] = ['accent', 'red', 'violet', 'amber', 'green', 'blue'];

/** Asks the server about the form's key: "type|from|to|part". */
function checkLeave(key: string) {
  const [leaveTypeId, from, to, part] = key.split('|');
  return api.requests.preview({ leave_type_id: Number(leaveTypeId), start_date: from, end_date: to, day_part: part as DayPart });
}

/** What the "sent" page shows, kept from the moment of sending. */
type SentInfo = { request: EmployeeRequest; typeName: string; tone: Tone; dates: string; days: number; after: number | undefined; file: PickedFile | null };

export default function NewLeave() {
  const palette = useTone();
  const t = useT();
  const photoSource = usePhotoSource();
  const lang = useLang();
  const types = useLoad(api.leave.types, 'leave-types');

  const [chosenTypeId, setTypeId] = useState<number | null>(null);
  const [start, setStart] = useState<string | null>(null);

  // Balances are per calendar year with no carry-over: leave in January next year spends next
  // year's balance, so the tiles show the year of the first chosen day, not always this one.
  const thisYear = Number(todayYmd().slice(0, 4));
  const year = start ? Number(start.slice(0, 4)) : thisYear;
  const loadBalances = useCallback(() => api.leave.balances(year === thisYear ? undefined : year), [year, thisYear]);
  const balances = useLoad(loadBalances, year === thisYear ? 'balances' : `balances:${year}`);
  const otherYear = year === thisYear ? null : year;
  const [end, setEnd] = useState<string | null>(null);
  const [part, setPart] = useState<DayPart>('full');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [month, setMonth] = useState(() => monthOf(todayYmd()));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState<SentInfo | null>(null);

  const active = useMemo(() => (types.data ?? []).filter((type) => type.is_active), [types.data]);
  // The first type is chosen for you, so the form is never empty.
  const typeId = chosenTypeId ?? active[0]?.id ?? null;
  const type = active.find((item) => item.id === typeId) ?? null;
  const typeTone = TYPE_TONES[Math.max(0, active.findIndex((item) => item.id === typeId)) % TYPE_TONES.length];
  const lastDay = end ?? start;
  const singleDay = !!start && start === lastDay;
  const halfDayOk = !!type?.allow_half_day && singleDay;
  const dayPart: DayPart = halfDayOk ? part : 'full';

  // Ask the server what these dates come to, a moment after the last change.
  const key = typeId && start && lastDay ? `${typeId}|${start}|${lastDay}|${dayPart}` : null;
  const { preview, checking } = usePreview(key, checkLeave);

  // Tap one day, then the last day. A tap before the first day starts again from there.
  const pickDate = (ymd: string) => {
    setSendError(null);
    if (!start || end || ymd < start) {
      setStart(ymd);
      setEnd(null);
    } else {
      setEnd(ymd);
    }
  };

  const setRange = (from: string, to: string) => {
    setSendError(null);
    setStart(from);
    setEnd(to === from ? null : to);
    setMonth(monthOf(from));
  };

  const openSheet = () => {
    if (start) setMonth(monthOf(start));
    setSheetOpen(true);
  };

  // Camera or photo library: the sheet asks which.
  const pickPhoto = async () => {
    const asset = await photoSource.pick({ quality: 0.7 });
    if (!asset) return;
    setFile({ uri: asset.uri, name: asset.fileName ?? 'document.jpg', type: asset.mimeType ?? 'image/jpeg' });
  };

  // The check runs without the photo, so it always reports a missing document: that one is
  // handled by the photo box below, not shown as a problem with the dates.
  // Past days: the server refuses them too, but saying so here is instant and in the app's language.
  // Older servers don't send the setting; then only the server decides.
  const pastBlocked = type?.allow_past_dates === false && !!start && start < todayYmd();
  // Our message stands in for the server's (English) start-date one, so it isn't said twice.
  const problems = pastBlocked ? [t('newLeave.pastDate'), ...otherProblems(preview, 'start_date')] : otherProblems(preview);
  const needsFile = !!preview?.attachment_required || !!preview?.problems.attachment;
  const canSend = !!type && !!start && !checking && !!preview && problems.length === 0 && (!needsFile || !!file) && !sending;

  const balanceFor = (leaveType: LeaveType) => balances.data?.balances.find((b) => b.leave_type.id === leaveType.id);
  const typeName = (leaveType: { name: string; name_km: string | null }) => (lang === 'km' && leaveType.name_km ? leaveType.name_km : leaveType.name);
  const daysText = (n: number) => (n === 1 ? t('common.day') : t('common.days', { n: formatDays(n) }));

  const send = async () => {
    if (!type || !start || !lastDay || !preview) return;
    setSending(true);
    setSendError(null);
    try {
      // A photo is optional for most types, so it goes along whenever one was added.
      const request = await api.requests.create(
        { leave_type_id: type.id, start_date: start, end_date: lastDay, day_part: dayPart, reason: reason.trim() || undefined },
        file,
      );
      // Balances and the list changed: load them fresh next time they show.
      clearCache('balances');
      clearCache('requests');
      setSent({
        request,
        typeName: typeName(type),
        tone: typeTone,
        dates: dateRange(start, lastDay, lang),
        days: preview.total,
        after: preview.balances[0] ? (preview.balances[0].usable_after ?? preview.balances[0].after) : undefined,
        file,
      });
    } catch (err) {
      setSendError(err instanceof ApiError ? err.message : t('common.somethingWrong'));
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    const { request, file: sentFile } = sent;
    return (
      <RequestSent
        name={sent.typeName}
        dates={sent.dates}
        tone={sent.tone}
        icon={CalendarDays}
        status={request.status}
        waitingOn={request.waiting_on?.name}
        rows={[
          { label: t('request.days'), value: daysText(sent.days) },
          ...(sent.after !== undefined ? [{ label: t('newLeave.leftAfterShort'), value: formatDays(sent.after) }] : []),
          ...(sentFile ? [{ label: t('newLeave.document'), value: sentFile.name, icon: FileText }] : []),
        ]}
        onDone={() => goBack('/leave')}
        onView={() => router.replace({ pathname: '/request/[id]', params: { id: String(request.id) } })}
      />
    );
  }

  // The "When" shortcuts: tomorrow, next Monday, and next week Monday to Friday.
  const today = todayYmd();
  const nextMonday = addDays(startOfWeek(today), 7);
  const quick = [
    { id: 'tomorrow', label: t('newLeave.tomorrow'), from: addDays(today, 1), to: addDays(today, 1) },
    { id: 'monday', label: weekdayLong(nextMonday, lang), from: nextMonday, to: nextMonday },
    { id: 'week', label: t('newLeave.nextWeek'), from: nextMonday, to: addDays(nextMonday, 4) },
  ];
  const quickId = quick.find((q) => q.from === start && q.to === lastDay)?.id;

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <KeyboardView>
        <ScrollView contentContainerClassName="pb-6" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <ScreenHeader title={t('newLeave.title')} />

          <View className="gap-5 px-5">
            {/* 1. Which leave: a 2 x 2 grid of tiles */}
            <View className="gap-2.5">
              <Label text={t('newLeave.type')} />
              {types.loading ? (
                <View className="flex-row flex-wrap gap-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <View key={i} className="w-[48.5%]">
                      <Skeleton height={76} radius={18} />
                    </View>
                  ))}
                </View>
              ) : types.error ? (
                <ErrorState message={types.error} onRetry={types.reload} />
              ) : (
                <View className="flex-row flex-wrap justify-between gap-y-2.5">
                  {active.map((leaveType, index) => (
                    <TypeTile
                      key={leaveType.id}
                      name={typeName(leaveType)}
                      sub={leaveType.requires_balance ? balanceText(balanceFor(leaveType), otherYear, t) : t('newLeave.noLimit')}
                      tone={TYPE_TONES[index % TYPE_TONES.length]}
                      chosen={leaveType.id === typeId}
                      onPress={() => setTypeId(leaveType.id)}
                    />
                  ))}
                </View>
              )}
            </View>

            {/* 2. What it does to the balance */}
            {type && <BalanceCard type={type} balance={balanceFor(type)} preview={preview} checking={checking} hasDates={!!start} tone={typeTone} thisYear={thisYear} />}

            {/* 3. When */}
            <View className="gap-2.5">
              <Label text={t('newLeave.when')} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
                {quick.map((q) => (
                  <Chip key={q.id} text={q.label} on={quickId === q.id} onPress={() => setRange(q.from, q.to)} />
                ))}
                <Chip text={t('newLeave.pickDates')} icon={CalendarDays} on={!!start && !quickId} onPress={openSheet} />
              </ScrollView>
              <View className="flex-row gap-2.5">
                <DateButton label={t('newLeave.from')} value={start} onPress={openSheet} />
                <DateButton label={t('newLeave.to')} value={lastDay} onPress={openSheet} />
              </View>

              {halfDayOk && (
                <Animated.View entering={FadeIn.duration(200)} style={{ marginTop: 4 }}>
                  <Segmented
                    options={[
                      { value: 'full', label: t('newLeave.full') },
                      { value: 'am', label: t('newLeave.am') },
                      { value: 'pm', label: t('newLeave.pm') },
                    ]}
                    value={part}
                    onChange={setPart}
                  />
                </Animated.View>
              )}

              {/* What's wrong with the dates, from the server */}
              {start && problems.length > 0 && (
                <Animated.View entering={FadeIn.duration(200)} style={{ gap: 4, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: `${palette.red}14` }}>
                  {problems.map((problem) => (
                    <Text key={problem} className="text-sm" style={{ color: palette.red }}>
                      {problem}
                    </Text>
                  ))}
                </Animated.View>
              )}
              {start && !checking && !preview && (
                <View className="rounded-2xl px-4 py-3" style={{ backgroundColor: `${palette.red}14` }}>
                  <Text className="text-sm" style={{ color: palette.red }}>
                    {t('common.couldntLoad')}
                  </Text>
                </View>
              )}
            </View>

            {/* 4. Why, and a photo of a document */}
            <View className="gap-2.5">
              <Label text={`${t('newLeave.reason')} ${t('common.optional')}`} />
              <View className="flex-row gap-2.5">
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  placeholder={t('newLeave.reasonPlaceholder')}
                  placeholderTextColor={palette.gray}
                  multiline
                  maxLength={1000}
                  className="h-24 flex-1 rounded-2xl border border-border bg-card p-3 text-base text-foreground"
                  style={lang === 'km' ? { textAlignVertical: 'top', fontFamily: khmerFamily(undefined) } : { textAlignVertical: 'top' }}
                  selectionColor={palette.accent}
                />
                <PhotoBox file={file} required={needsFile && !file} onPress={pickPhoto} />
              </View>
              {needsFile && !file && (
                <Text className="text-xs" style={{ color: palette.amber }}>
                  {t('newLeave.documentRequired')}
                </Text>
              )}
              {file && <AttachmentRow file={file} onOpen={pickPhoto} onRemove={() => setFile(null)} />}
            </View>
          </View>
        </ScrollView>

        {/* The bar at the bottom: what you're asking for, and Send */}
        <View className="gap-2 border-t border-border bg-card px-5 pb-2 pt-3">
          {sendError && (
            <View accessibilityRole="alert" className="rounded-xl bg-destructive/10 px-3 py-2">
              <Text className="text-sm text-destructive">{sendError}</Text>
            </View>
          )}
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              {start ? (
                <>
                  <View className="flex-row items-center gap-2">
                    <Text className="text-lg font-bold text-foreground">{preview ? daysText(preview.total) : dateRange(start, lastDay ?? start, lang)}</Text>
                    {checking && <ActivityIndicator size="small" color={palette.accent} />}
                  </View>
                  <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                    {preview ? dateRange(start, lastDay ?? start, lang) : t('newLeave.checking')}
                  </Text>
                </>
              ) : (
                <Text className="text-sm text-muted-foreground">{t('newLeave.pickHint')}</Text>
              )}
            </View>
            <SendButton text={t(sending ? 'newLeave.sending' : 'newLeave.send')} busy={sending} disabled={!canSend} onPress={send} />
          </View>
        </View>
      </KeyboardView>

      <DateSheet
        open={sheetOpen}
        month={month}
        onMonth={setMonth}
        start={start}
        end={lastDay}
        onPick={pickDate}
        isDisabled={type?.allow_past_dates === false ? (ymd) => ymd < todayYmd() : undefined}
        doneText={start ? `${t('common.done')} · ${dateRange(start, lastDay ?? start, lang)}` : t('common.done')}
        hint={t(!start || end ? 'newLeave.pickStart' : 'newLeave.pickEnd')}
        onClose={() => setSheetOpen(false)}
      />
      {photoSource.sheet}
    </SafeAreaView>
  );
}

type TFn = ReturnType<typeof useT>;

function balanceText(balance: LeaveBalance | undefined, otherYear: number | null, t: TFn) {
  if (!balance) return ' ';
  const n = formatDays(Math.max(0, usableOf(balance)));
  return otherYear ? t('newLeave.leftInYear', { n, year: otherYear }) : `${n} ${t('leave.available')}`;
}

/** One leave type as a tile: tinted in its colour, ringed with a check when chosen. */
function TypeTile({ name, sub, tone, chosen, onPress }: { name: string; sub: string; tone: Tone; chosen: boolean; onPress: () => void }) {
  const palette = useTone();
  const color = palette[tone];
  return (
    <Tap onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: chosen }} style={{ width: '48.5%' }}>
      <View
        // Grows with a long name, and to match the taller tile beside it.
        className="min-h-[76px] grow justify-between gap-1.5 rounded-[18px] p-3"
        style={{ backgroundColor: `${color}${chosen ? '24' : '12'}`, borderWidth: 2, borderColor: chosen ? color : 'transparent' }}>
        <View className="flex-row items-start justify-between gap-1">
          {/* Khmer names all start with the same long word, so cut to one line they look identical. */}
          <Text className="flex-1 text-[15px] font-semibold text-foreground" numberOfLines={3}>
            {name}
          </Text>
          <View
            className="size-5 items-center justify-center rounded-full"
            style={{ backgroundColor: chosen ? color : 'transparent', borderWidth: chosen ? 0 : 1.5, borderColor: `${color}66` }}>
            {chosen && <Icon as={Check} size={12} color="#fff" strokeWidth={3} />}
          </View>
        </View>
        <Text className="text-xs font-medium" style={{ color }}>
          {sub}
        </Text>
      </View>
    </Tap>
  );
}

/**
 * What this request does to the balance: the days left after it in big type, and a bar of
 * used (and waiting) / this request / left. Red when the request asks for more than is left.
 */
function BalanceCard({ type, balance, preview, checking, hasDates, tone, thisYear }: { type: LeaveType; balance?: LeaveBalance; preview: LeavePreview | null; checking: boolean; hasDates: boolean; tone: Tone; thisYear: number }) {
  const palette = useTone();
  const t = useT();
  const color = palette[tone];
  const thisRequest = preview?.total ?? 0;

  // A type without a balance (unpaid leave, say) has nothing to count down.
  if (!type.requires_balance || !balance) {
    return (
      <View className="flex-row items-center gap-3 rounded-3xl bg-card p-4" style={{ borderWidth: 1, borderColor: `${color}33` }}>
        <View className="size-11 items-center justify-center rounded-2xl" style={{ backgroundColor: `${color}1F` }}>
          <Icon as={CalendarDays} size={20} color={color} />
        </View>
        <View className="flex-1">
          <Text className="text-lg font-bold text-foreground">{hasDates && preview ? formatDays(thisRequest) : '–'}</Text>
          <Text className="text-xs text-muted-foreground">{t('newLeave.thisRequest')}</Text>
        </View>
        <Pill text={t('newLeave.noLimit')} tone={tone} />
      </View>
    );
  }

  // The preview's figures are for the request's own year (and up to its last day); before any
  // dates are chosen it's the balance loaded for the tiles.
  const inYear = preview?.balances[0] ?? balance;
  const usable = Math.max(0, usableOf(inYear));
  // Over the limit is judged on the exact balance, the same way the server refuses it.
  const exactAfter = preview?.balances[0]?.after ?? inYear.available;
  const over = exactAfter < 0;
  // Shown in half days: what's left to ask for, or how much too many (17 left, 17.5 asked → -0.5).
  const after = over ? usable - thisRequest : preview?.balances[0] ? (preview.balances[0].usable_after ?? exactAfter) : usable;
  const spent = inYear.used + inYear.pending;
  const total = Math.max(spent + usable, spent + thisRequest, 1);
  const shownYear = inYear.year !== thisYear ? inYear.year : null;
  // Next year's monthly leave starts at 0 and grows each month: say so, or "0 left" looks wrong.
  const earnedLater = shownYear !== null && shownYear > thisYear && type.accrual === 'monthly';
  const share = (n: number) => `${Math.max(0, Math.min(100, (n / total) * 100))}%` as const;
  const bigColor = over ? palette.red : color;

  return (
    <View className="gap-3 rounded-3xl bg-card p-4" style={{ borderWidth: 1, borderColor: `${bigColor}33` }}>
      <View className="flex-row items-end justify-between">
        <View>
          <View className="flex-row items-baseline gap-1.5">
            <Text className="text-[34px] font-bold leading-10" style={{ color: bigColor }}>
              {formatDays(after)}
            </Text>
            {checking && <ActivityIndicator size="small" color={color} />}
          </View>
          <Text className="text-xs text-muted-foreground">
            {shownYear ? t(hasDates ? 'newLeave.leftAfterInYear' : 'newLeave.leftNowInYear', { year: shownYear }) : t(hasDates ? 'newLeave.leftAfterLabel' : 'newLeave.leftNow')}
          </Text>
        </View>
        {hasDates && preview && (
          <View className="items-end">
            <Text className="text-lg font-bold text-foreground">{formatDays(thisRequest)}</Text>
            <Text className="text-xs text-muted-foreground">{t('newLeave.thisRequest')}</Text>
          </View>
        )}
      </View>

      <View className="h-2.5 flex-row overflow-hidden rounded-full bg-muted">
        <View style={{ width: share(spent), backgroundColor: `${color}55` }} />
        <View style={{ width: share(thisRequest), backgroundColor: over ? palette.red : color }} />
      </View>

      <View className="flex-row gap-4">
        <Legend color={`${color}55`} text={`${t('newLeave.used')} ${formatDays(spent)}`} />
        <Legend color={over ? palette.red : color} text={`${t('newLeave.thisRequest')} ${formatDays(thisRequest)}`} />
        <Legend color={palette.gray} text={`${t('newLeave.left')} ${formatDays(Math.max(0, after))}`} muted />
      </View>

      {earnedLater && (
        <Text className="text-xs text-muted-foreground">{t('newLeave.earnedMonthly', { year: shownYear })}</Text>
      )}
    </View>
  );
}

function Legend({ color, text, muted }: { color: string; text: string; muted?: boolean }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className="size-2 rounded-full" style={{ backgroundColor: muted ? 'transparent' : color, borderWidth: muted ? 1.5 : 0, borderColor: color }} />
      <Text className="text-xs text-muted-foreground">{text}</Text>
    </View>
  );
}

function Chip({ text, on, onPress, icon }: { text: string; on: boolean; onPress: () => void; icon?: typeof CalendarDays }) {
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <View className={cn('h-10 flex-row items-center gap-1.5 rounded-full px-3.5', on ? 'bg-primary' : 'border border-border bg-card')}>
        {icon && <Icon as={icon} size={15} className={on ? 'text-primary-foreground' : 'text-foreground'} />}
        <Text className={cn('text-sm font-semibold', on ? 'text-primary-foreground' : 'text-foreground')}>{text}</Text>
      </View>
    </Tap>
  );
}

/** "From" / "To": shows the day, opens the calendar sheet. */
function DateButton({ label, value, onPress }: { label: string; value: string | null; onPress: () => void }) {
  const t = useT();
  const lang = useLang();
  return (
    <Tap onPress={onPress} accessibilityRole="button" style={{ flex: 1 }}>
      <View className="gap-0.5 rounded-2xl border border-border bg-card px-3.5 py-2.5">
        <Text className="text-xs text-muted-foreground">{label}</Text>
        <Text className={cn('text-[15px] font-semibold', value ? 'text-foreground' : 'text-muted-foreground')} numberOfLines={1}>
          {value ? shortDate(value, lang) : t('newLeave.choose')}
        </Text>
      </View>
    </Tap>
  );
}

/** The square next to the reason: "Add photo", or the photo itself once picked. */
function PhotoBox({ file, required, onPress }: { file: PickedFile | null; required: boolean; onPress: () => void }) {
  const palette = useTone();
  const t = useT();
  const color = required ? palette.amber : palette.accent;
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={t(file ? 'newLeave.changePhoto' : 'newLeave.addPhoto')}>
      {file ? (
        <Image source={{ uri: file.uri }} className="size-24 rounded-2xl" resizeMode="cover" />
      ) : (
        <View
          className="size-24 items-center justify-center gap-1 rounded-2xl px-1"
          style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: `${color}88`, backgroundColor: `${color}0F` }}>
          <Icon as={ImagePlus} size={22} color={color} />
          <Text className="text-center text-[11px] font-semibold" style={{ color }} numberOfLines={2}>
            {t('newLeave.addPhoto')}
          </Text>
        </View>
      )}
    </Tap>
  );
}

function SendButton({ text, busy, disabled, onPress }: { text: string; busy: boolean; disabled: boolean; onPress: () => void }) {
  const off = disabled || busy;
  return (
    <Tap onPress={onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: off, busy }}>
      <View className={cn('h-12 flex-row items-center gap-2 rounded-2xl bg-primary px-5', off && 'opacity-40')}>
        {busy ? <ActivityIndicator size="small" color="#fff" /> : <Icon as={Send} size={17} className="text-primary-foreground" />}
        <Text className="text-[15px] font-semibold text-primary-foreground">{text}</Text>
      </View>
    </Tap>
  );
}

/** What's wrong with the request, apart from the missing document (and `skip`, said elsewhere). */
function otherProblems(preview: LeavePreview | null, skip?: string): string[] {
  return Object.entries(preview?.problems ?? {})
    .filter(([field]) => field !== 'attachment' && field !== skip)
    .map(([, message]) => message);
}

function Label({ text }: { text: string }) {
  return <Text className="text-[15px] font-semibold text-foreground">{text}</Text>;
}
