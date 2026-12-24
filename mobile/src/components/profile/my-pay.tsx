// Profile's "My pay" tab: the latest payslip, your salary, and every payslip, newest first. Tap
// one to open it in a sheet. Amounts start hidden and hide again when you leave the page:
// phones get passed around. The server only ever sends your own, already approved payslips.
import { useFocusEffect } from 'expo-router';
import { ChevronRight, ReceiptText } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, ErrorState, Skeleton, SkeletonList } from '@/components/app/states';
import { Divider, SurfaceCard } from '@/components/app/surface-card';
import { Tap } from '@/components/app/tap';
import { NetPayCard } from '@/components/profile/net-pay-card';
import { PayslipSheet } from '@/components/profile/payslip-sheet';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { MyPay as MyPayData } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { useLang, useT } from '@/lib/i18n';
import { HIDDEN_MONEY, formatMoney, payStatus, periodTitle } from '@/lib/money';
import { fullDate, monthName } from '@/lib/time';

export function MyPay({ data, error, onRetry }: { data: MyPayData | null; error: string | null; onRetry: () => void }) {
  const t = useT();
  const lang = useLang();
  const tone = useTone();
  const [shown, setShown] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  useFocusEffect(
    useCallback(
      () => () => {
        setShown(false);
        setOpenId(null);
      },
      [],
    ),
  );

  if (!data) {
    if (error) return <ErrorState message={error} onRetry={onRetry} />;
    return (
      <View className="gap-3">
        <Skeleton height={176} radius={28} />
        <SkeletonList rows={3} />
      </View>
    );
  }

  const toggle = () => setShown(!shown);
  const money = (amount: string | number, currency: string) => (shown ? formatMoney(amount, currency) : HIDDEN_MONEY);
  const { salary, payslips } = data;
  const latest = payslips[0];
  const open = payslips.find((slip) => slip.id === openId) ?? null;

  if (!latest && !salary) return <EmptyState icon={ReceiptText} title={t('home.noPay')} text={t('pay.noneText')} />;

  return (
    <View className="gap-4">
      {latest ? (
        <NetPayCard
          label={t('home.netPay')}
          period={periodTitle(latest, lang)}
          amount={money(latest.net, latest.currency)}
          note={payStatus(latest, t, lang)}
          paid={latest.status === 'paid'}
          shown={shown}
          onToggle={toggle}
        />
      ) : (
        salary && (
          <NetPayCard
            label={t('home.currentSalary')}
            period={t(salary.pay_type === 'daily' ? 'pay.perDay' : 'pay.perMonth')}
            amount={money(salary.amount, salary.currency)}
            note={t('pay.since', { date: fullDate(salary.effective_from, lang) })}
            shown={shown}
            onToggle={toggle}
          />
        )
      )}

      {latest && salary && (
        <SurfaceCard className="flex-row items-center gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-[15px] font-medium text-foreground">{t('home.currentSalary')}</Text>
            <Text className="text-[13px] text-muted-foreground">{t('pay.since', { date: fullDate(salary.effective_from, lang) })}</Text>
          </View>
          <View className="items-end">
            <Text className="text-[15px] font-semibold text-foreground" style={{ fontVariant: ['tabular-nums'] }}>
              {money(salary.amount, salary.currency)}
            </Text>
            <Text className="text-[13px] text-muted-foreground">{t(salary.pay_type === 'daily' ? 'pay.perDay' : 'pay.perMonth')}</Text>
          </View>
        </SurfaceCard>
      )}

      <View className="gap-2.5">
        <Text className="px-0.5 text-[15px] font-semibold text-muted-foreground">{t('pay.payslips')}</Text>
        {payslips.length === 0 ? (
          <SurfaceCard>
            <Text className="text-[13px] leading-5 text-muted-foreground">{t('pay.noneText')}</Text>
          </SurfaceCard>
        ) : (
          <SurfaceCard className="p-0">
            {payslips.map((slip, i) => (
              <View key={slip.id}>
                {i > 0 && <Divider className="ml-[72px]" />}
                <Tap onPress={() => setOpenId(slip.id)} scaleTo={0.98} accessibilityLabel={`${t('pay.payslip')}, ${periodTitle(slip, lang)}`}>
                  <View className="flex-row items-center gap-3 px-4 py-3">
                    <View className="size-11 items-center justify-center rounded-xl px-0.5" style={{ backgroundColor: `${tone.accent}1A` }}>
                      <Text className="text-[12px] font-bold" style={{ color: tone.accent }} numberOfLines={1} adjustsFontSizeToFit>
                        {monthName(slip.period_end, lang, 'short')}
                      </Text>
                    </View>
                    <View className="min-w-0 flex-1">
                      <Text className="text-[15px] font-semibold text-foreground" numberOfLines={1}>
                        {periodTitle(slip, lang)}
                      </Text>
                      <Text className="text-[13px] text-muted-foreground" numberOfLines={1}>
                        {payStatus(slip, t, lang)}
                      </Text>
                    </View>
                    <Text className="shrink-0 text-[15px] font-semibold text-foreground" style={{ fontVariant: ['tabular-nums'] }}>
                      {money(slip.net, slip.currency)}
                    </Text>
                    <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
                  </View>
                </Tap>
              </View>
            ))}
          </SurfaceCard>
        )}
      </View>

      <PayslipSheet slip={open} shown={shown} onToggle={toggle} onClose={() => setOpenId(null)} />
    </View>
  );
}
