// Every photo upload asks first: take one with the camera, or choose one from the phone's photos.
//
//   const photoSource = usePhotoSource();
//   const asset = await photoSource.pick({ allowsEditing: true, aspect: [1, 1] });
//   if (asset) ...
//   return <>...{photoSource.sheet}</>;
//
// `pick` opens the sheet and resolves with the photo, or null if the person closed the sheet,
// cancelled the camera or the library, or said no to the camera.
import * as ImagePicker from 'expo-image-picker';
import { Camera, Images, type LucideIcon } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { BottomSheet } from '@/components/app/bottom-sheet';
import { Divider } from '@/components/app/surface-card';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/lib/i18n';

type Options = Pick<ImagePicker.ImagePickerOptions, 'allowsEditing' | 'aspect' | 'quality'>;
type Source = 'camera' | 'library';

// iOS can't open the camera or the photo library while the sheet's Modal is still closing.
const SHEET_CLOSE_MS = Platform.OS === 'ios' ? 400 : 0;

export function usePhotoSource() {
  const t = useT();
  const [open, setOpen] = useState(false);
  // The waiting pick(): resolved once the person chooses or closes the sheet.
  const pending = useRef<{ options: Options; resolve: (asset: ImagePicker.ImagePickerAsset | null) => void } | null>(null);

  const finish = (asset: ImagePicker.ImagePickerAsset | null) => {
    pending.current?.resolve(asset);
    pending.current = null;
  };

  const pick = useCallback((options: Options = {}) => {
    // A second tap while the sheet is open replaces the first ask.
    pending.current?.resolve(null);
    return new Promise<ImagePicker.ImagePickerAsset | null>((resolve) => {
      pending.current = { options, resolve };
      setOpen(true);
    });
  }, []);

  const close = () => {
    setOpen(false);
    finish(null);
  };

  const choose = (source: Source) => {
    const options = pending.current?.options ?? {};
    setOpen(false);
    setTimeout(() => void launch(source, options).then(finish, () => finish(null)), SHEET_CLOSE_MS);
  };

  const launch = async (source: Source, options: Options) => {
    const settings: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, ...options };
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        showMessage(t('photoSource.cameraDenied'));
        return null;
      }
    }
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(settings) : await ImagePicker.launchImageLibraryAsync(settings);
    return result.canceled ? null : (result.assets[0] ?? null);
  };

  const sheet = (
    <BottomSheet open={open} onClose={close}>
      <Text className="px-1 pt-1 text-xl font-bold tracking-tight text-foreground">{t('photoSource.title')}</Text>
      <View className="overflow-hidden rounded-2xl bg-background">
        <SourceRow icon={Camera} label={t('photoSource.camera')} onPress={() => choose('camera')} />
        <Divider className="ml-[60px]" />
        <SourceRow icon={Images} label={t('photoSource.library')} onPress={() => choose('library')} />
      </View>
      <Tap onPress={close} scaleTo={0.98} style={{ height: 50, borderRadius: 14, overflow: 'hidden' }}>
        <View className="flex-1 items-center justify-center bg-secondary">
          <Text className="text-[15px] font-semibold text-foreground">{t('common.cancel')}</Text>
        </View>
      </Tap>
    </BottomSheet>
  );

  return { pick, sheet };
}

function SourceRow({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} scaleTo={0.98}>
      <View className="flex-row items-center gap-3 px-4 py-3.5">
        <View className="size-8 items-center justify-center rounded-lg bg-muted">
          <Icon as={icon} size={17} strokeWidth={1.9} className="text-foreground" />
        </View>
        <Text className="flex-1 text-[15px] text-foreground">{label}</Text>
      </View>
    </Tap>
  );
}

function showMessage(message: string) {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert(message);
}
