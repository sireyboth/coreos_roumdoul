// Colleagues: find someone and call or write to them (approved design "3. Colleagues").
// The server only sends people in the branches you may see, and no private details.
import { Mail, Phone, SearchX, Search } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, TextInput, View } from 'react-native';

import { ActionButton } from '@/components/app/action-button';
import { Avatar } from '@/components/app/avatar';
import { BottomSheet } from '@/components/app/bottom-sheet';
import { Glass, useGlass } from '@/components/app/glass';
import { GlassBackdrop } from '@/components/app/glass-backdrop';
import { GlassChip } from '@/components/app/glass-chip';
import { ScreenHeader } from '@/components/app/screen-header';
import { EmptyState, ErrorState, SkeletonList } from '@/components/app/states';
import { Divider } from '@/components/app/surface-card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useLoad } from '@/hooks/use-load';
import { api, type Colleague } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { khmerFamily } from '@/lib/fonts';
import { useLang, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';

const RADIUS = 26;

/** Each person keeps the same colour everywhere on this screen. */
function useFaceColor() {
  const tone = useTone();
  const colors = [tone.blue, tone.violet, tone.green, tone.amber, tone.red];
  return (person: Colleague) => colors[person.id % colors.length];
}

export default function Colleagues() {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const tone = useTone();
  const { me } = useSession();
  const { data, error, loading, refreshing, refresh, reload } = useLoad(api.colleagues.all, 'colleagues');
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState<number | null>(null);
  const [open, setOpen] = useState<Colleague | null>(null);

  const people = useMemo(() => (data ?? []).filter((person) => person.id !== me?.employee?.id), [data, me?.employee?.id]);
  const departments = useMemo(() => {
    const found = new Map<number, string>();
    people.forEach((person) => person.department && found.set(person.department.id, person.department.name));
    return [...found];
  }, [people]);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return people.filter(
      (person) =>
        (department === null || person.department?.id === department) &&
        [person.name, person.name_km, person.nickname, person.job_title].some((text) => (text ?? '').toLowerCase().includes(words)),
    );
  }, [people, department, query]);

  return (
    <View className="flex-1 bg-background">
      <GlassBackdrop />
      <FlatList
        data={shown}
        keyExtractor={(person) => String(person.id)}
        contentContainerClassName="pb-10"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={refresh}
        ListHeaderComponent={
          <>
            <ScreenHeader title={t('colleagues.title')} subtitle={data ? t(shown.length === 1 ? 'colleagues.person' : 'colleagues.people', { n: shown.length }) : null} />
            <View className="gap-3.5 px-4 pb-3.5">
              <Glass radius={24} style={{ height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Icon as={Search} size={19} color={glass.muted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('colleagues.search')}
                  placeholderTextColor={glass.muted}
                  accessibilityLabel={t('colleagues.search')}
                  autoCorrect={false}
                  returnKeyType="search"
                  selectionColor={tone.accent}
                  className="h-full min-w-0 flex-1 text-base text-foreground"
                  style={[{ outlineWidth: 0 }, lang === 'km' && { fontFamily: khmerFamily(undefined) }]}
                />
              </Glass>
              {departments.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="-mx-4" contentContainerClassName="gap-2 px-4">
                  <GlassChip text={t('colleagues.everyone')} on={department === null} onPress={() => setDepartment(null)} />
                  {departments.map(([id, name]) => (
                    <GlassChip key={id} text={name} on={department === id} onPress={() => setDepartment(id)} />
                  ))}
                </ScrollView>
              )}
            </View>
          </>
        }
        ListEmptyComponent={
          <View className="px-4">
            {loading ? (
              <SkeletonList rows={6} height={68} />
            ) : error ? (
              <ErrorState message={error} onRetry={reload} />
            ) : people.length === 0 ? (
              <EmptyState icon={SearchX} title={t('colleagues.empty')} />
            ) : (
              <EmptyState icon={SearchX} title={t('colleagues.noMatch')} text={t('colleagues.noMatchText')} />
            )}
          </View>
        }
        renderItem={({ item, index }) => <Row person={item} first={index === 0} last={index === shown.length - 1} onPress={() => setOpen(item)} />}
      />
      <BottomSheet open={open !== null} onClose={() => setOpen(null)}>
        {open && <Person person={open} />}
      </BottomSheet>
    </View>
  );
}

// The rows look like one glass card but are drawn one by one, so a company of 500 still scrolls smoothly.
function Row({ person, first, last, onPress }: { person: Colleague; first: boolean; last: boolean; onPress: () => void }) {
  const glass = useGlass();
  const faceColor = useFaceColor();
  return (
    <View
      className="mx-4"
      style={{
        backgroundColor: glass.fill,
        borderColor: glass.border,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        ...(first && { borderTopWidth: 1, borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, paddingTop: 4 }),
        ...(last && { borderBottomWidth: 1, borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS, paddingBottom: 4 }),
      }}>
      <Pressable accessibilityRole="button" onPress={onPress} className="h-[68px] flex-row items-center gap-3.5 px-4 active:opacity-60">
        <Avatar name={person.name} photo={person.photo_url} size={46} color={faceColor(person)} />
        <View className="min-w-0 flex-1">
          <Text className="text-base font-semibold text-foreground" numberOfLines={1}>
            {person.name}
          </Text>
          {!!person.job_title && (
            <Text className="text-[13px]" style={{ color: glass.muted }} numberOfLines={1}>
              {person.job_title}
            </Text>
          )}
        </View>
        {person.department && (
          <Text className="max-w-[110px] text-xs" style={{ color: glass.muted }} numberOfLines={1}>
            {person.department.name}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

function Person({ person }: { person: Colleague }) {
  const t = useT();
  const faceColor = useFaceColor();
  // The list has no managers; the rest shows at once and the manager's row joins it.
  const load = useCallback(() => api.colleagues.get(person.id), [person.id]);
  const { data: full } = useLoad(load, `colleague:${person.id}`);
  const rows = [
    { label: t('profile.phone'), value: person.phone },
    { label: t('profile.email'), value: person.email },
    { label: t('profile.department'), value: person.department?.name },
    { label: t('profile.branch'), value: person.branch?.name },
    { label: t('profile.manager'), value: full?.manager?.name },
  ].filter((row) => !!row.value);
  // Nothing on this phone can call or write email (a tablet): the number is still there to read.
  const launch = (url: string) => void Linking.openURL(url).catch(() => undefined);
  const { phone, email } = person;

  return (
    <View className="gap-4 pb-1 pt-2">
      <View className="flex-row items-center gap-4">
        <Avatar name={person.name} photo={person.photo_url} size={76} color={faceColor(person)} />
        <View className="min-w-0 flex-1">
          <Text className="text-[22px] font-bold leading-7 tracking-tight text-foreground" numberOfLines={2}>
            {person.name}
          </Text>
          {!!person.job_title && (
            <Text className="text-[15px] text-muted-foreground" numberOfLines={2}>
              {person.job_title}
            </Text>
          )}
        </View>
      </View>
      {(phone || email) && (
        <View className="flex-row gap-2.5">
          {phone && (
            <View className="flex-1">
              <ActionButton text={t('colleagues.call')} icon={Phone} onPress={() => launch(`tel:${phone.replace(/[^\d+]/g, '')}`)} />
            </View>
          )}
          {email && (
            <View className="flex-1">
              <ActionButton text={t('colleagues.email')} icon={Mail} variant={phone ? 'secondary' : 'primary'} onPress={() => launch(`mailto:${email}`)} />
            </View>
          )}
        </View>
      )}
      <View>
        {rows.map((row, i) => (
          <View key={row.label}>
            {i > 0 && <Divider />}
            <View className="flex-row justify-between gap-4 px-0.5 py-3">
              <Text className="text-[15px] text-muted-foreground">{row.label}</Text>
              <Text className="min-w-0 flex-1 text-right text-[15px] font-semibold text-foreground" numberOfLines={1} selectable>
                {row.value}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
