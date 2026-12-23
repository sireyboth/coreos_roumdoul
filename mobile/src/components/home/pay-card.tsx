// Home's pay card: what the last payslip paid out, or the current salary before the first one.
// Amounts stay hidden until asked for, and hide again when leaving Home: phones get passed around.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { WalletCard } from '@/components/app/card-wallet';
import { Skeleton } from '@/components/app/states';
import { CardButton, CardFacts, CardFigure } from '@/components/home/card-parts';
import { Text } from '@/components/ui/text';
import type { MyPay } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { dateRange, monthLabel, monthOf } from '@/lib/time';

const INK = '#DDF3EA';
const SOFT_INK = '#A9CFC1';
const HIDDEN = '••••';

export function usePayCard({ data, error, reload }: { data: MyPay | null; error: string | null; reload: () => void }): WalletCard {
  const t = useT();
  const lang = useLang();
  const [shown, setShown] = useState(false);
  useFocusEffect(useCallback(() => () => setShown(false), []));

  const slip = data?.payslips[0];
  const salary = data?.salary;
  const money = slip ? { amount: slip.net, currency: slip.currency } : salary;
  const day = (ymd: string) => dateRange(ymd, ymd, lang);

  return {
    key: 'pay',
    title: t('home.myPay'),
    hint: slip ? monthLabel(monthOf(slip.period_end), lang) : '',
    rgb: '14,58,47',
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
        <CardFigure
          value={shown ? formatMoney(money.amount, money.currency) : HIDDEN}
          size={34} // riel amounts are long: "1,650,000 ៛"
          ink={INK}
          softInk={SOFT_INK}
          action={<CardButton text={t(shown ? 'home.hideAmount' : 'home.showAmount')} onPress={() => setShown(!shown)} background="rgba(221,243,234,0.16)" ink={INK} />}
        />
        <CardFacts
          ink={INK}
          softInk={SOFT_INK}
          facts={
            slip
              ? [
                  { key: 'period', label: t('home.payPeriod'), value: dateRange(slip.period_start, slip.period_end, lang) },
                  ...(slip.paid_at ? [{ key: 'paid', label: t('home.paidOn'), value: day(slip.paid_at.slice(0, 10)) }] : []),
                ]
              : [{ key: 'since', label: t('home.since'), value: salary ? day(salary.effective_from) : '-' }]
          }
        />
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
      <CardButton text={t('common.retry')} onPress={onRetry} background="rgba(221,243,234,0.16)" ink={INK} />
    </>
  );
}
