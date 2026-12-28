// One request: its status, dates, each day, the reason, who it waits on or who answered.
//   - Your own, still waiting: a Cancel button.
//   - Someone else's that you can decide (their line manager, or an approver for their branch):
//     a note, Approve and Reject; Change type for leave; and, with requests.set_pay, the paid
//     days as switches. The server says what this person may do (`request.can`), the app only
//     shows those buttons, and the server checks again on every action.
import { useLocalSearchParams } from 'expo-router';
import { ArrowLeftRight, CalendarDays, Check, Hourglass, MessageSquareText, Paperclip, UserRound, X, XCircle } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Linking, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/app/action-button';
import { BottomSheet } from '@/components/app/bottom-sheet';
import { Pill } from '@/components/app/pill';
import { ScreenHeader } from '@/components/app/screen-header';
import { ErrorState, Skeleton } from '@/components/app/states';
import { SurfaceCard } from '@/components/app/surface-card';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { clearCache, useLoad } from '@/hooks/use-load';
import { goBack } from '@/lib/nav';
import { confirm } from '@/lib/confirm';
import { api, ApiError, photoUrl, type EmployeeRequest, type LeaveType } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { khmerFamily } from '@/lib/fonts';
import { lateEarlyOf, lateEarlyTime, requestAmount, requestTitle, STATUS_TONE } from '@/lib/day';
import { useLang, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { dateRange, shortDate } from '@/lib/time';
import { cn } from '@/lib/utils';

/** Lists and counts that change when a request is decided, so they load fresh next time. */
function forgetLists() {
  for (const key of ['approvals', 'waiting-count', 'requests', 'balances']) clearCache(key);
}

const failed = (title: string, err: unknown) => Alert.alert(title, err instanceof ApiError ? err.message : undefined);

export default function RequestDetail() {
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const { me } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => api.requests.get(Number(id)), [id]);
  const { data: request, error, loading, reload, setData } = useLoad(load);
  const [cancelling, setCancelling] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);

  // The paid days as the approver sets them: null until they tap one, then the dates ticked.
  const [paid, setPaid] = useState<string[] | null>(null);
  const [savingPay, setSavingPay] = useState(false);

  const isOwn = !!request && request.employee.id === me?.employee?.id;
  const lateEarly = request ? lateEarlyOf(request) : null;
  const canSetPay = !!request?.can.set_pay && request.type === 'leave';
  const serverPaid = useMemo(() => request?.dates.filter((d) => d.paid).map((d) => d.date) ?? [], [request]);
  const shownPaid = paid ?? serverPaid;
  const payChanged = paid !== null && [...paid].sort().join() !== [...serverPaid].sort().join();

  /** A fresh copy from the server after any change: new status, new buttons. */
  const replace = (next: EmployeeRequest) => {
    setData(next);
    setPaid(null);
    forgetLists();
  };

  const togglePaid = (date: string) =>
    setPaid((shownPaid.includes(date) ? shownPaid.filter((d) => d !== date) : [...shownPaid, date]).sort());

  const cancel = async () => {
    if (!request) return;
    setCancelling(true);
    try {
      replace(await api.requests.cancel(request.id));
    } catch (err) {
      failed(t('common.somethingWrong'), err);
    } finally {
      setCancelling(false);
    }
  };

  const confirmCancel = () =>
    confirm({ title: t('request.cancelTitle'), text: t('request.cancelText'), yes: t('request.cancel'), no: t('request.keep') }, () => void cancel());

  const savePaidDays = async () => {
    if (!request || paid === null) return;
    setSavingPay(true);
    try {
      replace(await api.requests.setPaidDays(request.id, paid));
      Alert.alert(t('approvals.paidDaysSaved'));
    } catch (err) {
      failed(t('common.somethingWrong'), err);
    } finally {
      setSavingPay(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <ScrollView contentContainerClassName="pb-8" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <ScreenHeader title={request ? requestTitle(request, lang, t) : t('request.title')} subtitle={request ? dateRange(request.start_date, request.end_date, lang) : null} />

        <View className="gap-4 px-5">
          {loading ? (
            <SurfaceCard className="gap-3">
              <Skeleton width={110} height={22} />
              <Skeleton height={16} />
              <Skeleton width="60%" height={16} />
            </SurfaceCard>
          ) : error || !request ? (
            <SurfaceCard>
              <ErrorState message={error ?? ''} onRetry={reload} />
            </SurfaceCard>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} style={{ gap: 16 }}>
              <SurfaceCard className="gap-4">
                <View className="flex-row items-center justify-between">
                  <Pill text={t(`leave.status.${request.status}`)} tone={STATUS_TONE[request.status]} />
                  <Text className="text-sm text-muted-foreground">{requestAmount(request, t)}</Text>
                </View>
                {!isOwn && (
                  <Line icon={UserRound} label={t('request.from')}>
                    {request.employee.branch ? `${request.employee.name} · ${request.employee.branch}` : request.employee.name}
                  </Line>
                )}
                <Answer request={request} />
              </SurfaceCard>

              <SurfaceCard className="gap-3">
                <Section icon={CalendarDays} title={canSetPay ? t('approvals.paidDays') : t('request.dates')}>
                  {canSetPay && (
                    <Text className="pb-1 text-xs leading-4 text-muted-foreground">
                      {t('approvals.paidDaysHint')}
                      {request.status === 'pending' ? ` ${t('approvals.paidDaysWithApprove')}` : ''}
                    </Text>
                  )}
                  {request.dates.map((date) => {
                    const isPaid = canSetPay ? shownPaid.includes(date.date) : date.paid;
                    const row = (
                      <View className="flex-row items-center justify-between py-1">
                        <Text className="text-foreground">
                          {shortDate(date.date, lang)}
                          {(date.part === 'am' || date.part === 'pm') && <Text className="text-muted-foreground">{` · ${t(date.part === 'am' ? 'newLeave.am' : 'newLeave.pm')}`}</Text>}
                        </Text>
                        {lateEarly ? (
                          <Text className="text-sm font-semibold text-foreground">{lateEarlyTime(lateEarly, t)}</Text>
                        ) : canSetPay ? (
                          <PaidSwitch on={isPaid} />
                        ) : (
                          <Text className="text-xs" style={{ color: isPaid ? palette.green : palette.gray }}>
                            {t(isPaid ? 'request.paid' : 'request.unpaid')}
                          </Text>
                        )}
                      </View>
                    );
                    return canSetPay ? (
                      <Tap
                        key={date.date}
                        onPress={() => togglePaid(date.date)}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: isPaid }}
                        accessibilityLabel={`${shortDate(date.date, lang)}, ${t(isPaid ? 'request.paid' : 'request.unpaid')}`}>
                        {row}
                      </Tap>
                    ) : (
                      <View key={date.date}>{row}</View>
                    );
                  })}
                  {/* Approved leave: corrected on its own. Waiting: the choice goes with Approve. */}
                  {canSetPay && request.status === 'approved' && payChanged && (
                    <View className="pt-2">
                      <ActionButton text={t('approvals.savePaidDays')} compact busy={savingPay} onPress={() => void savePaidDays()} />
                    </View>
                  )}
                </Section>

                {request.reason && (
                  <Section icon={MessageSquareText} title={t('request.reason')}>
                    <Text className="leading-6 text-foreground">{request.reason}</Text>
                  </Section>
                )}

                {request.attachments.length > 0 && (
                  <Section icon={Paperclip} title={t('request.files')}>
                    {request.attachments.map((file) => (
                      <Tap key={file.id} onPress={() => void Linking.openURL(photoUrl(file.url) ?? file.url)}>
                        <Text className="py-1 font-medium text-foreground underline" numberOfLines={1}>
                          {file.name}
                        </Text>
                      </Tap>
                    ))}
                  </Section>
                )}
              </SurfaceCard>

              {request.can.decide && <Decision request={request} paidDates={canSetPay && paid !== null ? paid : undefined} onDone={replace} />}

              {request.can.change_type && (
                <ActionButton text={t('approvals.changeType')} icon={ArrowLeftRight} variant="secondary" onPress={() => setTypeOpen(true)} />
              )}

              {/* Cancelling someone else's request needs a reason and stays on the web app. */}
              {isOwn && request.can.cancel && request.status === 'pending' && (
                <ActionButton text={t('request.cancel')} icon={XCircle} variant="secondary" destructive busy={cancelling} onPress={confirmCancel} />
              )}
              {request.status !== 'pending' && <ActionButton text={t('common.back')} variant="secondary" onPress={() => goBack(isOwn ? '/leave' : '/approvals')} />}
            </Animated.View>
          )}
        </View>
      </ScrollView>

      <BottomSheet open={typeOpen} onClose={() => setTypeOpen(false)}>
        {typeOpen && request && (
          <ChangeType
            request={request}
            onDone={(next) => {
              replace(next);
              setTypeOpen(false);
              Alert.alert(t('approvals.typeChanged'));
            }}
          />
        )}
      </BottomSheet>
    </SafeAreaView>
  );
}

/** A small on/off pill for a paid day: green "Paid", grey "Unpaid". */
function PaidSwitch({ on }: { on: boolean }) {
  const palette = useTone();
  const t = useT();
  const color = on ? palette.green : palette.gray;
  return (
    <View className="h-8 flex-row items-center gap-1.5 rounded-full px-3" style={{ backgroundColor: `${color}1A` }}>
      <Icon as={on ? Check : X} size={13} color={color} strokeWidth={3} />
      <Text className="text-xs font-semibold" style={{ color }}>
        {t(on ? 'request.paid' : 'request.unpaid')}
      </Text>
    </View>
  );
}

/** A note to the employee (needed to reject), then Approve or Reject. */
function Decision({ request, paidDates, onDone }: { request: EmployeeRequest; paidDates?: string[]; onDone: (next: EmployeeRequest) => void }) {
  const t = useT();
  const lang = useLang();
  const palette = useTone();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [noteMissing, setNoteMissing] = useState(false);
  const label = requestTitle(request, lang, t);

  const act = async (kind: 'approve' | 'reject') => {
    const notes = note.trim();
    setBusy(kind);
    try {
      const next =
        kind === 'approve'
          ? await api.requests.approve(request.id, { notes: notes || undefined, ...(paidDates ? { paid_dates: paidDates } : {}) })
          : await api.requests.reject(request.id, notes);
      onDone(next);
      Alert.alert(t(kind === 'approve' ? 'approvals.approved' : 'approvals.rejected', { label }));
    } catch (err) {
      // Someone else decided first, or a rule changed since it was sent: show the new state.
      failed(t('common.somethingWrong'), err);
      api.requests.get(request.id).then(onDone, () => undefined);
    } finally {
      setBusy(null);
    }
  };

  // A decision is final for the employee (they are notified at once), so ask first. The note
  // check runs before the question: no point confirming a reject the server would refuse.
  const ask = (kind: 'approve' | 'reject') => {
    const name = request.employee.name;
    if (kind === 'reject') {
      if (!note.trim()) {
        setNoteMissing(true);
        return;
      }
      confirm(
        { title: t('approvals.confirmRejectTitle', { name, label }), text: t('approvals.confirmRejectText', { name }), yes: t('approvals.reject'), no: t('common.cancel') },
        () => void act('reject'),
      );
      return;
    }
    // Leave with paid days chosen: say how many, so an unticked day isn't a surprise later.
    const leaveDays = request.dates.filter((d) => d.part !== 'late' && d.part !== 'early');
    const paidLine = paidDates ? ` ${t('approvals.confirmPaid', { paid: paidDates.length, total: leaveDays.length })}` : '';
    confirm(
      {
        title: t('approvals.confirmApproveTitle', { name, label }),
        text: t('approvals.confirmApproveText', { name, amount: requestAmount(request, t), dates: dateRange(request.start_date, request.end_date, lang) }) + paidLine,
        yes: t('approvals.approve'),
        no: t('common.cancel'),
        destructive: false,
      },
      () => void act('approve'),
    );
  };

  return (
    <SurfaceCard className="gap-3">
      <Text className="text-[13px] font-semibold text-muted-foreground">{t('approvals.decision')}</Text>
      <TextInput
        value={note}
        onChangeText={(text) => {
          setNote(text);
          if (text.trim()) setNoteMissing(false);
        }}
        placeholder={t('approvals.notePlaceholder')}
        placeholderTextColor={palette.gray}
        accessibilityLabel={t('request.note')}
        multiline
        maxLength={500}
        className={cn('min-h-[84px] rounded-2xl bg-muted px-4 py-3 text-base text-foreground', noteMissing && 'border border-destructive')}
        style={lang === 'km' ? { textAlignVertical: 'top', fontFamily: khmerFamily(undefined) } : { textAlignVertical: 'top' }}
        selectionColor={palette.accent}
      />
      {noteMissing && <Text className="text-[13px] text-destructive">{t('approvals.noteMissing')}</Text>}
      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <ActionButton text={t('approvals.reject')} icon={X} variant="secondary" destructive busy={busy === 'reject'} disabled={busy === 'approve'} onPress={() => ask('reject')} />
        </View>
        <View className="flex-1">
          <ActionButton text={t('approvals.approve')} icon={Check} busy={busy === 'approve'} disabled={busy === 'reject'} onPress={() => ask('approve')} />
        </View>
      </View>
    </SurfaceCard>
  );
}

/** Pick another leave type for the same dates, with an optional remark to the employee. */
function ChangeType({ request, onDone }: { request: EmployeeRequest; onDone: (next: EmployeeRequest) => void }) {
  const t = useT();
  const lang = useLang();
  const palette = useTone();
  const types = useLoad(api.leave.types, 'leave-types');
  const [picked, setPicked] = useState<LeaveType | null>(null);
  const [remark, setRemark] = useState('');
  const [saving, setSaving] = useState(false);
  const nameOf = (type: LeaveType) => (lang === 'km' && type.name_km ? type.name_km : type.name);
  const choices = (types.data ?? []).filter((type) => type.is_active && type.id !== request.leave_type?.id);

  const save = async () => {
    if (!picked) return;
    setSaving(true);
    try {
      onDone(await api.requests.changeType(request.id, picked.id, remark.trim() || undefined));
    } catch (err) {
      failed(t('common.somethingWrong'), err);
    } finally {
      setSaving(false);
    }
  };

  // Approved leave moves balance and attendance at once: ask first. Waiting leave just changes.
  const submit = () =>
    request.status === 'approved' && picked
      ? confirm({ title: t('approvals.confirmTypeTitle', { name: nameOf(picked) }), text: t('approvals.confirmTypeBody'), yes: t('approvals.saveType'), no: t('request.keep'), destructive: false }, () => void save())
      : void save();

  return (
    <View className="gap-3">
      <Text className="text-lg font-bold text-foreground">{t('approvals.changeTo', { label: requestTitle(request, lang, t) })}</Text>
      <Text className="text-[13px] text-muted-foreground">{t('approvals.typeRecheck')}</Text>
      {types.loading ? (
        <Skeleton height={120} radius={16} />
      ) : (
        <View className="gap-1.5">
          {choices.map((type) => {
            const on = picked?.id === type.id;
            return (
              <Tap key={type.id} onPress={() => setPicked(type)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                <View className={cn('h-12 flex-row items-center gap-3 rounded-2xl px-4', on ? 'bg-foreground' : 'bg-muted')}>
                  <Text className={cn('flex-1 text-[15px] font-semibold', on ? 'text-background' : 'text-foreground')} numberOfLines={1}>
                    {nameOf(type)}
                  </Text>
                  {on && <Icon as={Check} size={16} className="text-background" strokeWidth={3} />}
                </View>
              </Tap>
            );
          })}
        </View>
      )}
      <TextInput
        value={remark}
        onChangeText={setRemark}
        placeholder={t('approvals.typeRemark')}
        placeholderTextColor={palette.gray}
        accessibilityLabel={t('approvals.typeRemark')}
        maxLength={500}
        className="h-12 rounded-2xl bg-muted px-4 text-base text-foreground"
        style={lang === 'km' ? { fontFamily: khmerFamily(undefined) } : undefined}
        selectionColor={palette.accent}
      />
      <ActionButton text={t('approvals.saveType')} disabled={!picked} busy={saving} onPress={submit} />
    </View>
  );
}

/** Who has it now (waiting), or who answered and what they said. */
function Answer({ request }: { request: EmployeeRequest }) {
  const t = useT();

  if (request.status === 'pending') {
    return (
      <Line icon={Hourglass} label={t('request.waitingOn')}>
        {request.waiting_on?.name ?? t('request.anyApprover')}
      </Line>
    );
  }
  if (request.status === 'cancelled') {
    return (
      <Line icon={UserRound} label={t('request.cancelledBy')}>
        {request.cancelled_by?.name ?? '—'}
        {request.cancel_reason ? `\n${request.cancel_reason}` : ''}
      </Line>
    );
  }
  return (
    <View className="gap-3">
      <Line icon={UserRound} label={t('request.decidedBy')}>
        {request.decided_by?.name ?? '—'}
      </Line>
      {request.decision_notes && (
        <Line icon={MessageSquareText} label={t('request.note')}>
          {request.decision_notes}
        </Line>
      )}
    </View>
  );
}

function Line({ icon, label, children }: { icon: typeof Hourglass; label: string; children: React.ReactNode }) {
  return (
    <View className="flex-row gap-3">
      <View className="size-9 items-center justify-center rounded-[10px] bg-muted">
        <Icon as={icon} size={16} className="text-muted-foreground" />
      </View>
      <View className="flex-1 justify-center">
        <Text className="text-xs text-muted-foreground">{label}</Text>
        <Text className="font-semibold text-foreground">{children}</Text>
      </View>
    </View>
  );
}

function Section({ icon, title, children }: { icon: typeof Hourglass; title: string; children: React.ReactNode }) {
  return (
    <View className="gap-1.5 border-b border-border/70 pb-3 last:border-b-0">
      <View className="flex-row items-center gap-2">
        <Icon as={icon} size={15} className="text-muted-foreground" />
        <Text className="text-[13px] font-semibold text-muted-foreground">{title}</Text>
      </View>
      {children}
    </View>
  );
}
