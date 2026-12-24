// Turns something on the screen into a JPG and opens the phone's share menu (Telegram, Mail,
// Save image...), where the person picks the app. Phone only: the web preview can't share files.
import { shareAsync } from 'expo-sharing';
import { Platform } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import type { Picture } from '@/lib/save-photos';

export async function sharePicture({ view, name }: Picture): Promise<void> {
  const file = await captureRef(view, { format: 'jpg', quality: 0.95, fileName: name });
  try {
    // Only Android needs the type; iPhones read it from the file's name.
    await shareAsync(file, Platform.OS === 'android' ? { mimeType: 'image/jpeg' } : {});
  } finally {
    // On Android the chosen app may still be reading the file here, so it stays in the app's
    // private cache, which the phone empties by itself.
    if (Platform.OS === 'ios') releaseCapture(file);
  }
}
