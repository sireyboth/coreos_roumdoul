// The green "Net pay" card: what a payslip paid out. Same colours and amount as Home's pay card.
// Used on top of My pay (the latest payslip) and in the payslip's sheet.
import { View } from 'react-native';

import { PAY_CARD, PayAmount } from '@/components/app/pay-amount';
import { Text } from '@/components/ui/text';

type Props = {
  label: string;
  period: string;
  amount: string;
  note: string;
  /** Green dot when the money is out, amber while it is only approved. */
  paid?: boolean;
  shown: boolean;
  onToggle: () => void;
};

export function NetPayCard({ label, period, amount, note, paid, shown, onToggle }: Props) {
  return (
    <View className="rounded-[26px] px-5 pb-4 pt-4" style={{ backgroundColor: `rgb(${PAY_CARD.rgb})` }}>
      <View className="flex-row items-center justify-between gap-3">
        <Text className="shrink-0 text-[15px] font-semibold" style={{ color: PAY_CARD.ink }} numberOfLines={1}>
          {label}
        </Text>
        <Text className="min-w-0 flex-1 text-right text-[13px] font-medium leading-5" style={{ color: PAY_CARD.softInk }} numberOfLines={1}>
          {period}
        </Text>
      </View>
      <View className="py-3">
        <PayAmount value={amount} shown={shown} onToggle={onToggle} />
      </View>
      <View className="flex-row items-center gap-2 pt-3" style={{ borderTopWidth: 1, borderColor: 'rgba(221,243,234,0.14)' }}>
        {paid !== undefined && <View className="size-2 rounded-full" style={{ backgroundColor: paid ? '#34D399' : '#FBBF24' }} />}
        <Text className="min-w-0 flex-1 text-[13px] leading-5" style={{ color: PAY_CARD.softInk }} numberOfLines={1}>
          {note}
        </Text>
      </View>
    </View>
  );
}
