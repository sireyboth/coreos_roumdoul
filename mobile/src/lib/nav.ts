// "Back" that always goes somewhere. router.back() does nothing when there is no screen
// behind this one: a page opened from a link or a notification, or reloaded in the browser.
// Then we go to a sensible parent screen instead of leaving the person stuck.
import { router, type Href } from 'expo-router';

export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
