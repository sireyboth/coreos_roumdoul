// The page after sending any request: leave, late / early, or a scan to fix.
import { BellRing, Check, UserCheck, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/app/action-button';
import { Pill } from '@/components/app/pill';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { RequestStatus } from '@/lib/api';
import { type Tone, useTone } from '@/lib/brand';
import { STATUS_TONE } from '@/lib/day';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** One line of the receipt. */
export type ReceiptLine = { label: string; value: string; icon?: LucideIcon };

type Props = {
  /** What was asked for: "Annual leave", "Fix a scan". */
  name: string;
  dates: string;
  tone: Tone;
  icon: LucideIcon;
  status: RequestStatus;
  rows: ReceiptLine[];
  /** The manager it waits on, when the server names one. */
  waitingOn?: string | null;
  onDone: () => void;
  /** Opens the request, for kinds that have a page of their own. */
  onView?: () => void;
};

/**
 * After sending: a check that pops in with rings spreading out, a receipt of what was asked
 * for, and the three steps that come next, so nobody wonders "did it go through?".
 */
export function RequestSent({ name, dates, tone, icon, status, rows, waitingOn, onDone, onView }: Props) {
  const palette = useTone();
  const t = useT();

  const steps = [
    { icon: Check, title: t('newLeave.stepSent'), done: true },
    { icon: UserCheck, title: waitingOn ? t('newLeave.stepReviewBy', { name: waitingOn }) : t('newLeave.stepReview'), done: false },
    { icon: BellRing, title: t('newLeave.stepAnswer'), done: false },
  ];

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <ScrollView contentContainerClassName="grow justify-center gap-6 px-5 py-6" showsVerticalScrollIndicator={false}>
        {/* The check, with soft rings spreading out behind it */}
        <View className="items-center gap-4">
          <View className="size-36 items-center justify-center">
            <Ring color={palette.green} delay={0} />
            <Ring color={palette.green} delay={900} />
            <Animated.View entering={ZoomIn.duration(250)}>
              <View className="size-24 items-center justify-center rounded-full" style={{ backgroundColor: palette.green }}>
                <Icon as={Check} size={46} color="#fff" strokeWidth={3} />
              </View>
            </Animated.View>
          </View>
          <Animated.View entering={FadeIn.duration(200)} style={{ alignItems: 'center', gap: 6 }}>
            <Text className="text-[26px] font-bold text-foreground">{t('newLeave.sent')}</Text>
            <Text className="text-center text-[15px] leading-6 text-muted-foreground">{t('newLeave.sentText')}</Text>
          </Animated.View>
        </View>

        {/* Receipt */}
        <Animated.View entering={FadeIn.duration(200)}>
          <View className="overflow-hidden rounded-3xl bg-card" style={{ borderWidth: 1, borderColor: `${palette[tone]}33` }}>
            <View className="flex-row items-center gap-3 p-4" style={{ backgroundColor: `${palette[tone]}14` }}>
              <View className="size-11 items-center justify-center rounded-2xl" style={{ backgroundColor: palette[tone] }}>
                <Icon as={icon} size={20} color="#fff" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-bold text-foreground" numberOfLines={1}>
                  {name}
                </Text>
                <Text className="text-xs text-muted-foreground">{dates}</Text>
              </View>
              <Pill text={t(`leave.status.${status}`)} tone={STATUS_TONE[status]} />
            </View>
            <View className="gap-2.5 p-4">
              {rows.map((row) => (
                <ReceiptRow key={row.label} {...row} />
              ))}
            </View>
          </View>
        </Animated.View>

        {/* What happens next */}
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10 }}>
          <Text className="text-[15px] font-semibold text-foreground">{t('newLeave.nextTitle')}</Text>
          <View className="rounded-3xl bg-card p-4">
            {steps.map((step, index) => (
              <View key={index} className="flex-row gap-3">
                <View className="items-center">
                  <View
                    className="size-8 items-center justify-center rounded-full"
                    style={{ backgroundColor: step.done ? palette.green : `${palette.accent}1A` }}>
                    <Icon as={step.icon} size={15} color={step.done ? '#fff' : palette.accent} strokeWidth={2.5} />
                  </View>
                  {index < steps.length - 1 && <View className="my-1 w-0.5 flex-1 rounded-full bg-border" style={{ minHeight: 14 }} />}
                </View>
                <Text className={cn('flex-1 pt-1.5 text-sm', step.done ? 'font-semibold text-foreground' : 'text-muted-foreground', index < steps.length - 1 && 'pb-4')}>
                  {step.title}
                </Text>
              </View>
            ))}
          </View>
        </Animated.View>
      </ScrollView>

      <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10, paddingHorizontal: 20, paddingBottom: 16 }}>
        <ActionButton text={t('common.done')} onPress={onDone} />
        {onView && <ActionButton text={t('newLeave.viewRequest')} variant="secondary" onPress={onView} />}
      </Animated.View>
    </SafeAreaView>
  );
}

/** A soft ring that grows and fades behind the check: twice, then it stops. */
function Ring({ color, delay }: { color: string; delay: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withDelay(delay, withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), 2, false)));
  }, [delay, progress]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 * (1 - progress.get()),
    transform: [{ scale: 0.7 + progress.get() * 0.8 }],
  }));
  return <Animated.View style={[{ position: 'absolute', width: 96, height: 96, borderRadius: 48, backgroundColor: color }, style]} />;
}

function ReceiptRow({ label, value, icon }: ReceiptLine) {
  return (
    <View className="flex-row items-center justify-between gap-4">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <View className="flex-1 flex-row items-center justify-end gap-1.5">
        {icon && <Icon as={icon} size={14} className="text-muted-foreground" />}
        <Text className="shrink text-sm font-semibold text-foreground" numberOfLines={2}>
          {value}
        </Text>
      </View>
    </View>
  );
}
