// The page every short request form sits on: the soft colours, a title, the fields, and Send
// always in reach at the bottom, with what went wrong just above it.
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/app/action-button';
import { useGlass } from '@/components/app/glass';
import { GlassBackdrop } from '@/components/app/glass-backdrop';
import { KeyboardView } from '@/components/app/keyboard-view';
import { ScreenHeader } from '@/components/app/screen-header';
import { Text } from '@/components/ui/text';
import { useT } from '@/lib/i18n';

type Props = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  error?: string | null;
  sending: boolean;
  disabled: boolean;
  onSend: () => void;
};

export function FormScreen({ title, subtitle, children, error, sending, disabled, onSend }: Props) {
  const t = useT();
  return (
    <View className="flex-1 bg-background">
      <GlassBackdrop />
      <SafeAreaView edges={['bottom']} className="flex-1">
        <KeyboardView>
          <ScrollView contentContainerClassName="pb-6" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <ScreenHeader title={title} subtitle={subtitle} />
            <View className="gap-3.5 px-4">{children}</View>
          </ScrollView>
          <View className="gap-2 px-4 pb-3 pt-2">
            {error && (
              <View accessibilityRole="alert" className="rounded-2xl bg-card px-4 py-2.5">
                <Text className="text-sm text-destructive">{error}</Text>
              </View>
            )}
            <ActionButton text={t(sending ? 'newLeave.sending' : 'newLeave.send')} busy={sending} disabled={disabled} onPress={onSend} />
          </View>
        </KeyboardView>
      </SafeAreaView>
    </View>
  );
}

/** A small heading above a field, with an optional note on the right. */
export function FieldLabel({ text, note }: { text: string; note?: string }) {
  const glass = useGlass();
  return (
    <View className="-mb-1.5 flex-row items-baseline justify-between px-1.5">
      <Text className="text-sm font-semibold text-foreground">{text}</Text>
      {note && (
        <Text className="text-[13px]" style={{ color: glass.muted }}>
          {note}
        </Text>
      )}
    </View>
  );
}
