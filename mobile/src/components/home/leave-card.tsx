// Home's leave card: days left of the first leave type (usually annual leave), and the button
// to ask for some.
import { router } from 'expo-router';
import { View } from 'react-native';

import type { WalletCard } from '@/components/app/card-wallet';
import { Skeleton } from '@/components/app/states';
import { CardButton, CardFigure } from '@/components/home/card-parts';
import { Text } from '@/components/ui/text';
import type { LeaveBalances } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n';
import { formatDays } from '@/lib/time';

const INK = '#E6EAFF';
const SOFT_INK = '#B4BDEB';
const FILL = '#8FA0FF';
const TRACK = 'rgba(230,234,255,0.16)';
/** More days than this and one block per day gets too thin to see: draw one bar instead. */
const MAX_BLOCKS = 31;

export function useLeaveCard(data: LeaveBalances | null, loading: boolean): WalletCard {
  const t = useT();
  const lang = useLang();
  const first = data?.balances[0];
  const total = first ? first.full_year + first.adjustments : 0;
  const left = first ? Math.max(0, first.available) : 0;
  const blocks = total > 0 && total <= MAX_BLOCKS ? Math.ceil(total) : 1;
  const name = first ? (lang === 'km' && first.leave_type.name_km ? first.leave_type.name_km : first.leave_type.name) : '';

  return {
    key: 'leave',
    title: t('tabs.leave'),
    hint: first ? t('home.leaveLeft', { n: formatDays(first.available) }) : '',
    rgb: '31,41,92',
    ink: INK,
    softInk: SOFT_INK,
    body: (
      <>
        {loading && !first ? (
          <Skeleton width={130} height={44} />
        ) : (
          <CardFigure
            value={first ? formatDays(first.available) : '-'}
            note={first ? (total > 0 ? t('home.ofDays', { n: formatDays(total) }) : t('home.daysLeft')) : t('home.leaveBalance')}
            ink={INK}
            softInk={SOFT_INK}
            action={<CardButton text={t('home.requestLeave')} onPress={() => router.push('/leave-new')} background={INK} ink="#1F295C" />}
          />
        )}
        <View className="flex-row gap-[3px]">
          {Array.from({ length: blocks }, (_, i) => {
            // A half day left fills half of its block.
            const filled = blocks === 1 ? (total > 0 ? left / total : 0) : left - i;
            return (
              <View key={i} className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: TRACK }}>
                <View className="h-2 rounded-full" style={{ width: `${Math.min(1, Math.max(0, filled)) * 100}%`, backgroundColor: FILL }} />
              </View>
            );
          })}
        </View>
        <Text className="text-[13px]" style={{ color: SOFT_INK }} numberOfLines={1}>
          {name ? `${name} · ${data?.year}` : ' '}
        </Text>
      </>
    ),
  };
}
