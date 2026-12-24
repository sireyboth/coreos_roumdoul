// The payslip as a clean page to send to someone: always white and always with the amounts, also
// in dark mode or while the sheet hides them. It is drawn only while sharing, behind the sheet's
// content, because an iPhone can return an empty picture of a view outside the screen.
import { useRef } from 'react';
import { View, type ViewInstance } from 'react-native';

import { PAY_CARD } from '@/components/app/pay-amount';
import { Text } from '@/components/ui/text';
import type { MyPayslip } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n';
import { PAY_SECTIONS, formatMoney, payStatus, periodTitle, signOf } from '@/lib/money';
import { useSession } from '@/lib/session';
import { sharePicture } from '@/lib/share-picture';

// Fixed colours: this is paper, not a themed screen.
const INK = '#18181B';
const SOFT = '#71717A';
const LINE = '#E4E4E7';
const TABULAR = { fontVariant: ['tabular-nums' as const] };

export function PayslipPicture({ slip, onDone }: { slip: MyPayslip; onDone: (ok: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const { me } = useSession();
  const view = useRef<ViewInstance>(null);
  const started = useRef(false);
  const money = (amount: string | number) => formatMoney(amount, slip.currency);

  // Laid out means it can be photographed. Once only: a second layout must not share it twice.
  const start = () => {
    if (started.current) return;
    started.current = true;
    requestAnimationFrame(() => {
      sharePicture({ view, name: `payslip-${slip.period_end}` }).then(
        () => onDone(true),
        () => onDone(false),
      );
    });
  };

  return (
    <View ref={view} collapsable={false} aria-hidden pointerEvents="none" onLayout={start} className="absolute left-0 top-0 gap-5 p-6" style={{ width: 400, backgroundColor: '#FFFFFF' }}>
      <View className="flex-row items-start justify-between gap-4">
        <View className="min-w-0 flex-1">
          <Text className="text-lg font-bold" style={{ color: INK }}>
            {me?.company?.name ?? ''}
          </Text>
          <Text className="text-[13px] leading-5" style={{ color: SOFT }}>
            {[slip.employee?.name, slip.employee?.employee_code].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <View className="shrink-0 items-end">
          <Text className="text-[15px] font-semibold" style={{ color: INK }}>
            {t('pay.payslip')}
          </Text>
          <Text className="text-[13px] leading-5" style={{ color: SOFT }}>
            {periodTitle(slip, lang)}
          </Text>
        </View>
      </View>

      <View className="rounded-2xl px-5 py-4" style={{ backgroundColor: `rgb(${PAY_CARD.rgb})` }}>
        <Text className="text-[13px] leading-5" style={{ color: PAY_CARD.softInk }}>
          {t('home.netPay')}
        </Text>
        <Text className="text-3xl font-bold" style={[{ color: PAY_CARD.ink }, TABULAR]}>
          {money(slip.net)}
        </Text>
        <Text className="text-[13px] leading-5" style={{ color: PAY_CARD.softInk }}>
          {payStatus(slip, t, lang)}
        </Text>
      </View>

      {PAY_SECTIONS.map((section) => {
        const lines = slip.lines.filter((line) => section.kinds.includes(line.kind));
        if (lines.length === 0) return null;
        return (
          <View key={section.titleKey}>
            <Text className="pb-1.5 text-[13px] font-bold leading-5" style={{ color: SOFT }}>
              {t(section.titleKey)}
            </Text>
            {lines.map((line) => (
              <View key={line.id} className="flex-row items-start gap-4 py-2" style={{ borderTopWidth: 1, borderColor: LINE }}>
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-medium" style={{ color: INK }}>
                    {line.name}
                  </Text>
                  {!!line.explanation && (
                    <Text className="text-xs" style={{ color: SOFT }}>
                      {line.explanation}
                    </Text>
                  )}
                </View>
                <Text className="shrink-0 text-sm font-semibold" style={[{ color: INK }, TABULAR]}>
                  {`${signOf(section, line)}${money(line.amount)}`}
                </Text>
              </View>
            ))}
          </View>
        );
      })}

      <View className="gap-1.5 pt-3" style={{ borderTopWidth: 2, borderColor: INK }}>
        <Total label={t('pay.gross')} value={money(slip.gross)} />
        <Total label={t('home.netPay')} value={money(slip.net)} strong />
      </View>
    </View>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const text = strong ? 'text-base font-bold' : 'text-sm';
  return (
    <View className="flex-row justify-between gap-4">
      <Text className={text} style={{ color: strong ? INK : SOFT }}>
        {label}
      </Text>
      <Text className={text} style={[{ color: INK }, TABULAR]}>
        {value}
      </Text>
    </View>
  );
}
