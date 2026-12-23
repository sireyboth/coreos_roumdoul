// Shown instead of the whole app when the signed-in account has no employee record (an owner
// or admin who only uses the web app). Every staff screen needs an employee, and the server
// answers 422 "no_employee" for all of them, so one clear message beats a page of errors.
import { LogOut, UserX } from 'lucide-react-native';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ActionButton } from '@/components/app/action-button';
import { AppBar } from '@/components/app/app-bar';
import { ScreenHeader } from '@/components/app/screen-header';
import { SurfaceCard } from '@/components/app/surface-card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';

export function NoEmployee() {
  const t = useT();
  const { me, signOut } = useSession();

  return (
    <View className="flex-1 bg-background">
      {/* Shown instead of the app's Stack, so it draws the top bar itself. */}
      <AppBar />
      <ScreenHeader title={me?.user.name ?? ''} subtitle={me?.company?.name} />

      <Animated.View entering={FadeIn.duration(200)} style={{ paddingHorizontal: 20 }}>
        <SurfaceCard className="items-center gap-2 p-6">
          <View className="mb-2 size-12 items-center justify-center rounded-full bg-muted">
            <Icon as={UserX} size={22} className="text-muted-foreground" />
          </View>
          <Text className="text-center text-base font-semibold text-foreground">{t('common.noEmployeeTitle')}</Text>
          <Text className="text-center text-sm leading-5 text-muted-foreground">{t('common.noEmployeeText')}</Text>
          <Text className="text-center text-sm leading-5 text-muted-foreground">{t('common.noEmployeeHint')}</Text>
          <View className="mt-4 w-full">
            <ActionButton text={t('profile.signOut')} icon={LogOut} onPress={() => void signOut()} variant="secondary" destructive />
          </View>
        </SurfaceCard>
      </Animated.View>
    </View>
  );
}
