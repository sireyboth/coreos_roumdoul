// The order this person put their Home tiles in, kept on the phone. One order per user, so two
// people sharing a phone don't move each other's tiles.
import { useCallback, useEffect, useMemo, useState } from 'react';

import { getItem, setItem } from '@/lib/storage';

export function useTileOrder(userId: number | undefined, available: string[]) {
  const storageKey = `home_tiles_${userId ?? 0}`;
  const [saved, setSaved] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    getItem(storageKey)
      .then((text) => {
        const value: unknown = text ? JSON.parse(text) : [];
        if (!cancelled && Array.isArray(value)) setSaved(value.filter((key): key is string => typeof key === 'string'));
      })
      // Unreadable saved order: the normal order is a fine answer.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  // Tiles come and go between app versions: skip saved ones that no longer exist, and put new
  // ones at the end.
  const all = available.join(',');
  const order = useMemo(() => {
    const keys = all.split(',');
    const known = saved.filter((key) => keys.includes(key));
    return [...known, ...keys.filter((key) => !known.includes(key))];
  }, [all, saved]);

  const setOrder = useCallback(
    (next: string[]) => {
      setSaved(next);
      void setItem(storageKey, JSON.stringify(next));
    },
    [storageKey],
  );

  return [order, setOrder] as const;
}
