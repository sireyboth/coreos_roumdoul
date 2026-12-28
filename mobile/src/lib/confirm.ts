// "Are you sure?" before something that can't be undone.
import { Alert, Platform } from 'react-native';

/**
 * destructive (default true): the yes button is red on iPhone, for actions that remove or turn
 * something down (cancel, reject). Pass false for a positive action such as Approve.
 */
type Ask = { title: string; text: string; yes: string; no: string; destructive?: boolean };

export function confirm({ title, text, yes, no, destructive = true }: Ask, onYes: () => void) {
  // Alert has no buttons on the web preview: ask with the browser's own box there.
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n${text}`)) onYes();
    return;
  }
  Alert.alert(title, text, [
    { text: no, style: 'cancel' },
    { text: yes, style: destructive ? 'destructive' : 'default', onPress: onYes },
  ]);
}
