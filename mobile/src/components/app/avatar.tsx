// The person's photo, or their initials on a soft circle when there is none: grey, or a tint of `color`.
import { useState } from 'react';
import { Image, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { photoUrl } from '@/lib/api';

export function Avatar({ name, photo, size = 48, color }: { name: string; photo?: string | null; size?: number; color?: string }) {
  const src = photoUrl(photo);
  // A broken or expired link falls back to the initials instead of an empty circle.
  const [failed, setFailed] = useState(false);

  return (
    <View className="items-center justify-center overflow-hidden rounded-full bg-muted" style={{ width: size, height: size, ...(color && { backgroundColor: `${color}2E` }) }}>
      {src && !failed ? (
        <Image source={{ uri: src }} style={{ width: size, height: size }} onError={() => setFailed(true)} />
      ) : (
        <Text className="font-semibold text-muted-foreground" style={{ fontSize: size * 0.36, ...(color && { color }) }}>
          {initials(name)}
        </Text>
      )}
    </View>
  );
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}
