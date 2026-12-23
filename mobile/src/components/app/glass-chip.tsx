// One choice in a row of them (a day, a department, a month): glass, or solid when chosen.
import { View } from 'react-native';

import { Glass } from '@/components/app/glass';
import { Tap } from '@/components/app/tap';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

type Props = { text: string; on: boolean; onPress: () => void };

export function GlassChip({ text, on, onPress }: Props) {
  const content = <Text className={cn('text-sm font-semibold', on ? 'text-background' : 'text-foreground')}>{text}</Text>;
  const box = { height: 40, borderRadius: 20, paddingHorizontal: 16, justifyContent: 'center' } as const;
  return (
    <Tap onPress={onPress} accessibilityState={{ selected: on }}>
      {on ? (
        <View className="bg-foreground" style={box}>
          {content}
        </View>
      ) : (
        <Glass radius={20} style={box}>
          {content}
        </Glass>
      )}
    </Tap>
  );
}
