// One payslip, sliding up from the bottom: net pay, what you earned, what was taken off (and what
// the company waived), then the totals. Every total is the server's: the phone never adds up money.
//
// The company decides per role whether staff see how a line was worked out (payslip_details.view).
// Without it the server leaves the explanations and days out, and `details_hidden` is true.
import { HeartHandshake, Share } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { ActionButton } from '@/components/app/action-button';
import { BottomSheet } from '@/components/app/bottom-sheet';
import { ErrorState, SkeletonList } from '@/components/app/states';
import { Divider } from '@/components/app/surface-card';
import { DeductionDays } from '@/components/profile/deduction-days';
import { NetPayCard } from '@/components/profile/net-pay-card';
import { PayslipPicture } from '@/components/profile/payslip-picture';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useLoad } from '@/hooks/use-load';
import { api, type MyPayslipLine, type MyPayslipRow } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { useLang, useT } from '@/lib/i18n';
import { HIDDEN_MONEY, PAY_SECTIONS, formatMoney, payStatus, periodTitle, signOf, type PaySection } from '@/lib/money';

const TABULAR = { fontVariant: ['tabular-nums' as const] };
/** The most of the screen the payslip fills before it scrolls (the share button is below it). */
const MAX_SCREEN = 0.68;

type Props = { slip: MyPayslipRow | null; shown: boolean; onToggle: () => void; onClose: () => void };

export function PayslipSheet({ slip, shown, onToggle, onClose }: Props) {
  return (
    <BottomSheet open={!!slip} onClose={onClose}>
      {slip && <Payslip key={slip.id} slip={slip} shown={shown} onToggle={onToggle} />}
    </BottomSheet>
  );
}

/** The row you tapped already has the net pay, so that shows at once while the lines load. */
function Payslip({ slip, shown, onToggle }: { slip: MyPayslipRow; shown: boolean; onToggle: () => void }) {
  const t = useT();
  const lang = useLang();
  const { height } = useWindowDimensions();
  const load = useCallback(() => api.myPay.payslip(slip.id), [slip.id]);
  const { data, error, reload } = useLoad(load, `pay:slip:${slip.id}`);
  const money = (amount: string | number) => (shown ? formatMoney(amount, slip.currency) : HIDDEN_MONEY);

  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null);

  // The sheet is as tall as the payslip, so a short one leaves no empty space. When the lines
  // arrive or the days unfold it grows smoothly instead of jumping.
  const fit = useSharedValue(0);
  const fitStyle = useAnimatedStyle(() => ({ height: fit.get() }));
  const resize = (contentHeight: number) => {
    const next = Math.min(contentHeight, height * MAX_SCREEN);
    fit.set(fit.get() === 0 ? next : withTiming(next, { duration: 240, easing: Easing.out(Easing.cubic) }));
  };

  const share = () => {
    // The web preview has no other apps to send a file to.
    if (Platform.OS === 'web') return setNote({ text: t('pay.shareWeb'), failed: false });
    setNote(null);
    setSharing(true);
  };

  return (
    <View className="gap-3 overflow-hidden">
      {sharing && data && (
        <PayslipPicture
          slip={data}
          onDone={(ok) => {
            setSharing(false);
            if (!ok) setNote({ text: t('pay.shareFailed'), failed: true });
          }}
        />
      )}
      <Animated.View style={fitStyle}>
        <ScrollView className="flex-1 bg-card" contentContainerStyle={{ gap: 12, paddingBottom: 4 }} onContentSizeChange={(_, h) => resize(h)} showsVerticalScrollIndicator={false}>
          <Text className="px-1 pt-1 text-xl font-bold tracking-tight text-foreground">{t('pay.payslip')}</Text>
          <NetPayCard
            label={t('home.netPay')}
            period={periodTitle(slip, lang)}
            amount={money(slip.net)}
            note={[payStatus(slip, t, lang), slip.pay_group?.name].filter(Boolean).join(' · ')}
            paid={slip.status === 'paid'}
            shown={shown}
            onToggle={onToggle}
          />

          {!data ? (
            error ? (
              <ErrorState message={error} onRetry={reload} />
            ) : (
              <SkeletonList rows={3} height={72} />
            )
          ) : (
            <>
              {PAY_SECTIONS.map((section) => {
                const lines = data.lines.filter((line) => section.kinds.includes(line.kind));
                return lines.length > 0 && <LineSection key={section.titleKey} section={section} lines={lines} shown={shown} money={money} />;
              })}
              <View className="rounded-2xl bg-background px-4 py-1.5">
                <Total label={t('pay.gross')} value={money(data.gross)} />
                <Divider />
                <Total label={t('home.netPay')} value={money(data.net)} strong />
              </View>
              {data.details_hidden && <Text className="px-1 text-[13px] leading-5 text-muted-foreground">{t('pay.detailsHidden')}</Text>}
            </>
          )}
        </ScrollView>
      </Animated.View>
      <View className="gap-2 bg-card">
        {note && (
          <Text accessibilityRole="alert" className={`text-center text-[13px] leading-5 ${note.failed ? 'text-destructive' : 'text-muted-foreground'}`}>
            {note.text}
          </Text>
        )}
        <ActionButton text={t('pay.share')} icon={Share} onPress={share} busy={sharing} disabled={!data} />
      </View>
    </View>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-3 py-2.5">
      <Text className={strong ? 'text-[15px] font-bold text-foreground' : 'text-[15px] text-muted-foreground'}>{label}</Text>
      <Text className={strong ? 'text-[17px] font-bold text-foreground' : 'text-[15px] font-medium text-foreground'} style={TABULAR}>
        {value}
      </Text>
    </View>
  );
}

type Money = (amount: string | number) => string;

function LineSection({ section, lines, shown, money }: { section: PaySection; lines: MyPayslipLine[]; shown: boolean; money: Money }) {
  const t = useT();
  const palette = useTone();
  const color = palette[section.tone];
  return (
    <View className="rounded-2xl bg-background px-4 pb-1.5 pt-3">
      <View className="flex-row items-center gap-2 pb-1">
        <View className="size-2 rounded-full" style={{ backgroundColor: color }} />
        <Text className="text-[13px] font-bold" style={{ color }}>
          {t(section.titleKey)}
        </Text>
      </View>
      {lines.map((line, i) => (
        <View key={line.id}>
          {i > 0 && <Divider />}
          <Line line={line} sign={signOf(section, line)} shown={shown} money={money} />
        </View>
      ))}
    </View>
  );
}

function Line({ line, sign, shown, money }: { line: MyPayslipLine; sign: string; shown: boolean; money: Money }) {
  const t = useT();
  const { waiver } = line;
  return (
    <View className="gap-2 py-2.5">
      <View className="flex-row items-start gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-medium text-foreground">{line.name}</Text>
          {/* How it was worked out names rates and amounts, so it hides with them. */}
          {shown && !!line.explanation && <Text className="text-[13px] leading-5 text-muted-foreground">{line.explanation}</Text>}
          {line.adjusted && <Text className="text-[13px] text-muted-foreground">{t('pay.adjusted')}</Text>}
        </View>
        <View className="shrink-0 items-end">
          <Text className="text-[15px] font-semibold text-foreground" style={TABULAR}>
            {`${shown ? sign : ''}${money(line.amount)}`}
          </Text>
          {waiver && shown && (
            <Text className="text-[13px] text-muted-foreground line-through" style={TABULAR}>
              {money(waiver.original_amount)}
            </Text>
          )}
        </View>
      </View>
      {!!line.occurrences?.length && <DeductionDays line={line} days={line.occurrences} money={money} />}
      {waiver && <Waiver line={line} money={money} />}
    </View>
  );
}

/** The company forgave part or all of a deduction, with its message to you. */
function Waiver({ line, money }: { line: MyPayslipLine; money: Money }) {
  const t = useT();
  const { green } = useTone();
  if (!line.waiver) return null;
  return (
    <View className="flex-row gap-2.5 rounded-xl p-3" style={{ backgroundColor: `${green}1A` }}>
      <Icon as={HeartHandshake} size={17} color={green} />
      <View className="min-w-0 flex-1">
        <Text className="text-[13px] font-semibold" style={{ color: green }}>
          {Number(line.amount) > 0 ? t('pay.waivedPart', { amount: money(line.waiver.waived_amount) }) : t('pay.waivedAll')}
        </Text>
        {!!line.waiver.message && <Text className="mt-0.5 text-[13px] leading-5 text-foreground">{line.waiver.message}</Text>}
      </View>
    </View>
  );
}
