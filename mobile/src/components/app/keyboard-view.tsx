// Keeps what is being typed, and the button under it, above the keyboard. Wrap a screen's
// scrolling part and its bottom bar in it.
// The app bar above pushes the screen down, and KeyboardAvoidingView can't see that by itself:
// without the offset the bottom bar would stay partly under the keyboard.
// Docs: docs.expo.dev/guides/keyboard-handling
import { useHeaderHeight } from 'expo-router/react-navigation';
import { KeyboardAvoidingView } from 'react-native';

export function KeyboardView({ children }: { children: React.ReactNode }) {
  const headerHeight = useHeaderHeight();
  return (
    <KeyboardAvoidingView className="flex-1" behavior="padding" keyboardVerticalOffset={headerHeight}>
      {children}
    </KeyboardAvoidingView>
  );
}
