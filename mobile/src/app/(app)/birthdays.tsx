// Birthdays: who has theirs today, and who is next (approved design "5. Birthdays").
// The server sends the day and month only, never the year, so never anyone's age.
import { Cake } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { Avatar } from '@/components/app/avatar';
import { Confetti } from '@/components/app/confetti';
import { Glass, useGlass } from '@/components/app/glass';
import { GlassBackdrop } from '@/components/app/glass-backdrop';
import { GlassChip } from '@/components/app/glass-chip';
import { ScreenHeader } from '@/components/app/screen-header';
import { EmptyState, ErrorState, SkeletonList } from '@/components/app/states';
import { EspressoKbach } from '@/components/brand/espresso-kbach';
import { Text } from '@/components/ui/text';
import { useLoad } from '@/hooks/use-load';
import { api, type Birthday } from '@/lib/api';
import { GOLD_KBACH, useTone } from '@/lib/brand';
import { useLang, useT } from '@/lib/i18n';
import { dayNumber, monthLabel, monthName, monthOf, shortDate } from '@/lib/time';

/** Faces drawn when several people share today; the names are all there. */
const MAX_FACES = 3;

export default function Birthdays() {
  const t = useT();
  const lang = useLang();
  const tone = useTone();
  const { data, error, loading, refreshing, refresh, reload } = useLoad(api.birthdays, 'birthdays');
  const [picked, setPicked] = useState<string | null>(null);

  // Soonest first, as the server sends them. Someone whose day already passed this month comes
  // round next year, so their month is another "2027-12", at the end.
  const { today, months } = useMemo(() => {
    const ahead = new Map<string, Birthday[]>();
    if (data) ahead.set(monthOf(data.today), []);
    data?.data.filter((b) => b.days_until > 0).forEach((b) => ahead.set(monthOf(b.next_date), [...(ahead.get(monthOf(b.next_date)) ?? []), b]));
    return { today: data?.data.filter((b) => b.days_until === 0) ?? [], months: [...ahead] };
  }, [data]);

  // Opens on the first month with someone in it; an empty "This month" is only shown when tapped.
  const [month, list] = months.find(([key]) => key === picked) ?? months.find(([, people]) => people.length > 0) ?? months[0] ?? ['', []];
  const thisMonth = data ? monthOf(data.today) : '';
  const chipText = (key: string) => {
    if (key === thisMonth) return t('birthdays.thisMonth');
    // This month's name again means next year: say which year.
    return key.slice(5) === thisMonth.slice(5) ? monthLabel(key, lang) : monthName(key, lang);
  };

  return (
    <View className="flex-1 bg-background">
      <GlassBackdrop />
      <ScrollView
        contentContainerClassName="pb-10"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={tone.accent} colors={[tone.accent]} onRefresh={refresh} />}>
        <ScreenHeader title={t('birthdays.title')} subtitle={t('birthdays.subtitle')} />
        <View className="gap-3.5 px-4">
          {loading ? (
            <SkeletonList rows={5} height={72} />
          ) : !data ? (
            <ErrorState message={error ?? ''} onRetry={reload} />
          ) : data.data.length === 0 ? (
            <EmptyState icon={Cake} title={t('birthdays.empty')} text={t('birthdays.emptyText')} />
          ) : (
            <>
              {today.length > 0 && <TodayCard people={today} date={data.today} />}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-4" contentContainerClassName="gap-2 px-4">
                {months.map(([key]) => (
                  <GlassChip key={key} text={chipText(key)} on={key === month} onPress={() => setPicked(key)} />
                ))}
              </ScrollView>
              <Glass radius={26} style={{ paddingVertical: 4 }}>
                {list.length === 0 ? (
                  <Text className="px-5 py-8 text-center text-[15px] text-foreground">{t('birthdays.noneLeft')}</Text>
                ) : (
                  list.map((birthday) => <Row key={birthday.employee.id} birthday={birthday} />)
                )}
              </Glass>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function TodayCard({ people, date }: { people: Birthday[]; date: string }) {
  const t = useT();
  const lang = useLang();
  const only = people.length === 1 ? people[0].employee : null;
  const work = only && [only.job_title, only.branch?.name].filter(Boolean).join(' · ');
  return (
    <View className="items-center overflow-hidden rounded-[28px] px-5 py-[22px]">
      {/* Its own box, so the card's padding doesn't push the background down. */}
      <View className="absolute inset-0">
        <EspressoKbach pattern={0.2} />
      </View>
      <Confetti />
      <View className="flex-row">
        {people.slice(0, MAX_FACES).map(({ employee }, i) => (
          <View key={employee.id} className="rounded-full" style={{ borderWidth: 3, borderColor: GOLD_KBACH, backgroundColor: '#54341F', marginLeft: i > 0 ? -18 : 0 }}>
            <Avatar name={employee.name} photo={employee.photo_url} size={86} color={GOLD_KBACH} />
          </View>
        ))}
      </View>
      <Text className="mt-3.5 text-center text-sm" style={{ color: '#D9C3A5' }}>
        {`${t('common.today')} · ${shortDate(date, lang)}`}
      </Text>
      <Text className="text-center text-2xl font-bold leading-8 tracking-tight" style={{ color: '#FBF3E6' }}>
        {t('birthdays.happy', { name: people.map((b) => b.employee.name).join(', ') })}
      </Text>
      {!!work && (
        <Text className="text-center text-sm" style={{ color: '#D9C3A5' }}>
          {work}
        </Text>
      )}
    </View>
  );
}

function Row({ birthday }: { birthday: Birthday }) {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const tone = useTone();
  const { employee, next_date: date, days_until: days } = birthday;
  const soon = days <= 7;
  return (
    <View className="h-[72px] flex-row items-center gap-3.5 px-4">
      <View className="h-[52px] w-12 items-center justify-center rounded-[15px]" style={{ backgroundColor: glass.chip }}>
        <Text className="text-[11px] leading-[14px]" style={{ color: glass.muted }} numberOfLines={1}>
          {monthName(date, lang, 'short')}
        </Text>
        <Text className="text-xl font-bold leading-6 text-foreground">{dayNumber(date)}</Text>
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-base font-semibold text-foreground" numberOfLines={1}>
          {employee.name}
        </Text>
        <Text className="text-[13px]" style={{ color: glass.muted }} numberOfLines={1}>
          {[employee.job_title, employee.branch?.name].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Text className="text-[13px] font-semibold" style={{ color: soon ? tone.accent : glass.muted }}>
        {days === 1 ? t('newLeave.tomorrow') : t('birthdays.inDays', { n: days })}
      </Text>
    </View>
  );
}
