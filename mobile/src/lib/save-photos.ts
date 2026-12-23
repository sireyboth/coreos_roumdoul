// Saves pictures of things on the screen (e.g. the ID card) as JPGs in the phone's photos.
// Phone only: the web preview has no photos to save to.
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import type { RefObject } from 'react';
import type { ViewInstance } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

/** The view needs collapsable={false}, or Android may leave it out of the screen. */
export type Picture = { view: RefObject<ViewInstance | null>; name: string };

/** False when the person doesn't let the app add photos. */
export async function savePhotos(pictures: Picture[]): Promise<boolean> {
  // Only asks to add photos, never to see them: iPhones ask once, Android 13 and newer don't
  // ask at all. The empty list is needed: asking for "photo" is refused inside Expo Go.
  const { granted } = await requestPermissionsAsync(true, []);
  if (!granted) return false;
  for (const { view, name } of pictures) {
    const file = await captureRef(view, { format: 'jpg', quality: 0.95, fileName: name });
    try {
      await Asset.create(file);
    } finally {
      releaseCapture(file); // the photos have their own copy now
    }
  }
  return true;
}
