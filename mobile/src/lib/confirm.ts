// "Are you sure?" before something that can't be undone.
import { Alert, Platform } from 'react-native';

type Ask = { title: string; text: string; yes: string; no: string };

export function confirm({ title, text, yes, no }: Ask, onYes: () => void) {
  // Alert has no buttons on the web preview: ask with the browser's own box there.
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n${text}`)) onYes();
    return;
  }
  Alert.alert(title, text, [
    { text: no, style: 'cancel' },
    { text: yes, style: 'destructive', onPress: onYes },
  ]);
}
