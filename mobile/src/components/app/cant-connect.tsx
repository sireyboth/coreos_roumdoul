// Shown at start when the phone has a saved sign-in but the server doesn't answer. The session
// keeps trying in the background (lib/session.tsx); the button is for people who won't wait.
import { CloudOff, LogOut, RotateCcw } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { ActionButton } from '@/components/app/action-button';
import { AppBar } from '@/components/app/app-bar';
import { EmptyState } from '@/components/app/states';
import { Text } from '@/components/ui/text';
import { confirm } from '@/lib/confirm';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';

export function CantConnect() {
  const t = useT();
  const { reconnect, signOut } = useSession();
  const [busy, setBusy] = useState<'retry' | 'signOut' | null>(null);

  const run = (kind: 'retry' | 'signOut', action: () => Promise<void>) => {
    setBusy(kind);
    void action().finally(() => setBusy(null));
  };
  const askSignOut = () =>
    confirm({ title: t('profile.signOutTitle'), text: t('profile.signOutText'), yes: t('profile.signOut'), no: t('common.cancel') }, () => run('signOut', signOut));

  return (
    <View className="flex-1 bg-background">
      {/* Shown instead of the app's Stack, so it draws the top bar itself. */}
      <AppBar />
      <View className="flex-1 justify-center px-5 pb-16">
        <EmptyState
          icon={CloudOff}
          title={t('common.cantReachTitle')}
          text={t('common.cantReach')}
          action={
            <View className="gap-3">
              <ActionButton text={t('common.retry')} icon={RotateCcw} busy={busy === 'retry'} disabled={busy === 'signOut'} onPress={() => run('retry', reconnect)} />
              <ActionButton text={t('profile.signOut')} icon={LogOut} variant="secondary" destructive busy={busy === 'signOut'} disabled={busy === 'retry'} onPress={askSignOut} />
              <Text className="text-center text-xs leading-5 text-muted-foreground">{t('common.stillSignedIn')}</Text>
            </View>
          }
        />
      </View>
    </View>
  );
}
