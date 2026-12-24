// The days a deduction came from, as a small table: date, why, and what it cost. The heading says
// how many days cost money, so a long list can stay folded and still answer the main question.
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Divider } from '@/components/app/surface-card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { DeductionDay, MyPayslipLine } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n';
import { shortDate } from '@/lib/time';
import { cn } from '@/lib/utils';

/** More days than this start folded away. */
const FEW_DAYS = 2;

type Props = { line: MyPayslipLine; days: DeductionDay[]; money: (amount: string | number) => string };

export function DeductionDays({ line, days, money }: Props) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(days.length <= FEW_DAYS);

  // No amount means a rule charged several times together: then there is no count per day.
  const perDay = days.every((day) => day.amount !== undefined);
  const charged = days.filter((day) => !!day.amount).length;
  // Nothing was taken off in the end, so what the days would have cost is crossed out.
  const cancelled = Number(line.amount) === 0;
  // "1 charged" beside $0.00 would be wrong: say it only when the days really cost money.
  const showCount = perDay && (charged === 0 || !cancelled);

  return (
    <View className="overflow-hidden rounded-xl bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="min-h-11 flex-row items-center gap-2 px-3 active:opacity-70">
        <Text className="min-w-0 flex-1 text-[13px] font-semibold leading-5 text-foreground">{t('pay.days', { n: days.length })}</Text>
        {showCount && <Text className="text-[13px] leading-5 text-muted-foreground">{charged ? t('pay.charged', { n: charged }) : t('pay.allFree')}</Text>}
        <Icon as={open ? ChevronUp : ChevronDown} size={16} className="text-muted-foreground" />
      </Pressable>
      {open && (
        <>
          {days.map((day, i) => (
            <View key={`${day.date}-${day.reason}-${i}`}>
              <Divider />
              <View className="flex-row items-start gap-2 px-3 py-2">
                <Text className="w-[86px] text-[13px] leading-5 text-foreground">{shortDate(day.date, lang)}</Text>
                <Text className="min-w-0 flex-1 text-[13px] leading-5 text-muted-foreground">
                  {t(`pay.reason.${day.reason}`, { minutes: day.minutes ?? 0, days: day.days ?? 0 })}
                </Text>
                <Text
                  className={cn(
                    'shrink-0 text-right text-[13px] leading-5',
                    day.amount && !cancelled ? 'font-semibold text-foreground' : 'text-muted-foreground',
                    !!day.amount && cancelled && 'line-through',
                  )}
                  style={{ fontVariant: ['tabular-nums'] }}>
                  {day.amount === undefined ? t('pay.countedTogether') : day.amount === 0 ? t('pay.free') : money(day.amount)}
                </Text>
              </View>
            </View>
          ))}
          {/* A waiver has its own green note; a change by HR would otherwise look like a wrong sum. */}
          {line.adjusted && charged > 0 && (
            <>
              <Divider />
              <Text className="px-3 py-2 text-[13px] leading-5 text-muted-foreground">{t('pay.adjustedDays')}</Text>
            </>
          )}
        </>
      )}
    </View>
  );
}
