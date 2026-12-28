// Change your own photo: camera or library (the sheet asks), shrink, upload, then /me again so
// every screen shows the new one. Used by the Profile cover and by Edit profile.
//
//   const photo = useChangePhoto((url) => ...);   // optional: show the new photo at once
//   <Button onPress={photo.change} busy={photo.uploading} />
//   {photo.sheet}
import * as ImageManipulator from 'expo-image-manipulator';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { usePhotoSource } from '@/components/app/photo-source';
import { clearCache } from '@/hooks/use-load';
import { api, ApiError, MAX_PHOTO_BYTES } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';

/** Photos are shrunk to this width before upload: sharp on a phone, far under the 2 MB limit. */
const PHOTO_WIDTH = 1080;

export function useChangePhoto(onUploaded?: (photoUrl: string | null) => void) {
  const t = useT();
  const { refreshMe } = useSession();
  const photoSource = usePhotoSource();
  const [uploading, setUploading] = useState(false);

  const change = async () => {
    // Square, so it fits the round photo too.
    const asset = await photoSource.pick({ allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (!asset) return;
    // Shrinking a big photo takes a moment too, so the spinner starts before it.
    setUploading(true);
    try {
      const picked = await shrinkPhoto(asset);
      if (picked === 'too-big') {
        showMessage(t('profile.photoTooBig'));
        return;
      }
      const { photo_url } = await api.profile.uploadPhoto(picked);
      // Show the new photo at once, then let /me catch up for the other screens.
      onUploaded?.(photo_url);
      clearCache('home');
      clearCache('profile');
      await refreshMe();
    } catch (err) {
      showMessage(err instanceof ApiError ? err.message : t('common.somethingWrong'));
    } finally {
      setUploading(false);
    }
  };

  return { change, uploading, sheet: photoSource.sheet };
}

/**
 * Shrinks the picked photo and checks the size. The server takes 2 MB at most;
 * shrinking first means almost every phone photo fits, and anything still too big is refused
 * here with a clear message instead of a slow failed upload.
 */
async function shrinkPhoto(asset: { uri: string; width: number }): Promise<{ uri: string; name: string; type: string } | 'too-big'> {
  const context = ImageManipulator.ImageManipulator.manipulate(asset.uri);
  if (asset.width > PHOTO_WIDTH) context.resize({ width: PHOTO_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });

  const size = (await (await fetch(saved.uri)).blob()).size;
  if (size > MAX_PHOTO_BYTES) return 'too-big';
  return { uri: saved.uri, name: 'photo.jpg', type: 'image/jpeg' };
}

function showMessage(message: string) {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert(message);
}
