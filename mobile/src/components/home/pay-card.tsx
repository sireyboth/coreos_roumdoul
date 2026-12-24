// Home's pay card: what the last payslip paid out, or the current salary before the first one.
// Amounts stay hidden until asked for, and hide again when leaving Home: phones get passed around.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import type { WalletCard } from '@/components/app/card-wallet';
import { PAY_CARD, PayAmount } from '@/components/app/pay-amount';
import { Skeleton } from '@/components/app/states';
import { CardButton, CardFacts } from '@/components/home/card-parts';
import { Text } from '@/components/ui/text';
import type { MyPay } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n';
import { formatMoney, periodTitle } from '@/lib/money';
import { dateRange } from '@/lib/time';

const { ink: INK, softInk: SOFT_INK, button: BUTTON } = PAY_CARD;

export function usePayCard({ data, error, reload }: { data: MyPay | null; error: string | null; reload: () => void }): WalletCard {
  const t = useT();
  const lang = useLang();
  const [shown, setShown] = useState(false);
  useFocusEffect(useCallback(() => () => setShown(false), []));

  const slip = data?.payslips[0];
  const salary = data?.salary;
  const money = slip ? { amount: slip.net, currency: slip.currency } : salary;

  return {
    key: 'pay',
    title: t('home.myPay'),
    hint: slip ? periodTitle(slip, lang) : '',
    rgb: PAY_CARD.rgb,
    ink: INK,
    softInk: SOFT_INK,
    body: !data ? (
      error ? (
        <PayError message={error} onRetry={reload} />
      ) : (
        <Skeleton width={150} height={44} />
      )
    ) : !money ? (
      <Text className="text-[15px]" style={{ color: INK }}>
        {t('home.noPay')}
      </Text>
    ) : (
      <>
        <Text className="text-[13px]" style={{ color: SOFT_INK }} numberOfLines={1}>
          {t(slip ? 'home.netPay' : 'home.currentSalary')}
        </Text>
        <PayAmount value={formatMoney(money.amount, money.currency)} shown={shown} onToggle={() => setShown(!shown)} />
        <View className="flex-row items-center gap-3">
          <View className="min-w-0 flex-1">
            <CardFacts
              ink={INK}
              softInk={SOFT_INK}
              facts={[
                slip
                  ? { key: 'period', label: t('home.payPeriod'), value: dateRange(slip.period_start, slip.period_end, lang) }
                  : { key: 'since', label: t('home.since'), value: salary ? dateRange(salary.effective_from, salary.effective_from, lang) : '-' },
              ]}
            />
          </View>
          {/* `at` makes every press a new one: see profile.tsx. */}
          <CardButton
            text={t('common.seeAll')}
            onPress={() => router.navigate({ pathname: '/profile', params: { tab: 'pay', at: String(Date.now()) } })}
            background={BUTTON}
            ink={INK}
          />
        </View>
      </>
    ),
  };
}

function PayError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useT();
  return (
    <>
      <Text className="text-[13px]" style={{ color: INK }} numberOfLines={3}>
        {message}
      </Text>
      <CardButton text={t('common.retry')} onPress={onRetry} background={BUTTON} ink={INK} />
    </>
  );
}
