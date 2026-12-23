// The app's card: white on the grey page, a hairline edge, no shadow. Flat surfaces keep the
// screen calm; spacing and type do the work of separating things.
import { View, type ViewProps } from 'react-native';

import { cn } from '@/lib/utils';

type Props = ViewProps & { className?: string };

export function SurfaceCard({ className, children, ...props }: Props) {
  return (
    <View {...props} className={cn('overflow-hidden rounded-2xl border border-border/70 bg-card p-4', className)}>
      {children}
    </View>
  );
}

/** A thin line between rows inside a card. */
export function Divider({ className }: { className?: string }) {
  return <View className={cn('h-px bg-border/70', className)} />;
}
