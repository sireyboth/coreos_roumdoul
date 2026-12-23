// "Why?": a few words to the manager, with common answers to tap instead of typing.
import { ScrollView, TextInput, View } from 'react-native';

import { Glass, useGlass } from '@/components/app/glass';
import { Tap } from '@/components/app/tap';
import { Text } from '@/components/ui/text';
import { useTone } from '@/lib/brand';
import { khmerFamily } from '@/lib/fonts';
import { useLang, useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type Props = { value: string; onChange: (text: string) => void; placeholder: string; suggestions: string[] };

export function ReasonBox({ value, onChange, placeholder, suggestions }: Props) {
  const palette = useTone();
  const glass = useGlass();
  const t = useT();
  const lang = useLang();
  return (
    <Glass radius={22} style={{ paddingVertical: 12 }}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={glass.muted}
        accessibilityLabel={t('newLeave.reason')}
        multiline
        maxLength={1000}
        className="h-14 px-4 text-base text-foreground"
        style={lang === 'km' ? { textAlignVertical: 'top', fontFamily: khmerFamily(undefined) } : { textAlignVertical: 'top' }}
        selectionColor={palette.accent}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-2 px-3 pt-1">
        {suggestions.map((text) => {
          const on = value.trim() === text;
          return (
            <Tap key={text} onPress={() => onChange(text)} accessibilityState={{ selected: on }}>
              <View className={cn('h-10 justify-center rounded-full px-4', on && 'bg-foreground')} style={on ? undefined : { backgroundColor: glass.chip }}>
                <Text className={cn('text-sm font-semibold', on ? 'text-background' : 'text-foreground')}>{text}</Text>
              </View>
            </Tap>
          );
        })}
      </ScrollView>
    </Glass>
  );
}
