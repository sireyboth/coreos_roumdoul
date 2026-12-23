// Loads data for a screen, with the states every screen needs: first load, error, pull-to-refresh.
//
//   const load = useCallback(() => api.calendar.month(month), [month]);
//   const { data, error, loading, refreshing, refresh, reload } = useLoad(load, `calendar:${month}`);
//
// With a cache key, the last answer is kept in memory: coming back to a screen shows it at once
// and quietly loads a fresh copy behind it (no spinner on every tab switch).
// `load` must keep the same identity between renders (useCallback), or it would load forever.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api';

const cache = new Map<string, unknown>();

/** Forget cached answers, e.g. after sending a request (so balances reload) or signing out. */
export function clearCache(prefix = '') {
  for (const key of [...cache.keys()]) if (key.startsWith(prefix)) cache.delete(key);
}

const cached = <T>(key?: string) => (key ? ((cache.get(key) as T | undefined) ?? null) : null);

export function useLoad<T>(load: () => Promise<T>, cacheKey?: string) {
  const [data, setData] = useState<T | null>(() => cached<T>(cacheKey));
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Bumped to load again (pull to refresh, Try again).
  const [version, setVersion] = useState(0);

  // Another month (another cache key): show what's cached for it straight away, or nothing.
  // Done while rendering, not in an effect, so the old month never flashes for a frame.
  const [shownKey, setShownKey] = useState(cacheKey);
  if (shownKey !== cacheKey) {
    setShownKey(cacheKey);
    setData(cached<T>(cacheKey));
    setError(null);
  }

  useEffect(() => {
    // `cancelled` guards against a late answer: if the screen moved on (another month, or it
    // closed) before the server replied, that old reply is ignored instead of overwriting newer data.
    let cancelled = false;
    load()
      .then((result) => {
        if (cancelled) return;
        if (cacheKey) cache.set(cacheKey, result);
        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [load, cacheKey, version]);

  /** Pull to refresh: keep showing the data, with the spinner at the top. */
  const refresh = useCallback(() => {
    setRefreshing(true);
    setVersion((v) => v + 1);
  }, []);

  /** Try again after an error, or load a fresh copy quietly (e.g. coming back to a screen). */
  const reload = useCallback(() => {
    setError(null);
    setVersion((v) => v + 1);
  }, []);

  // Still waiting for the first answer: nothing to show and nothing went wrong.
  const loading = data === null && error === null;
  return { data, error, loading, refreshing, refresh, reload, setData };
}

/**
 * Runs `reload` each time the screen comes back into view (another tab, or closing the scanner
 * on top of it), but not on its first showing, which already loads.
 */
export function useReloadOnFocus(reload: () => void) {
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) reload();
      seen.current = true;
    }, [reload]),
  );
}
