// Asks the server what a form comes to, a moment after the last change: how many days a leave
// request takes, how late an arrival is, and anything that would stop it being sent.
//
// `key` holds everything the check depends on, as one string (null = not filled in yet). `load`
// turns it back into a request; define it outside the component, so it stays the same function.
import { useEffect, useState } from 'react';

const WAIT_MS = 350;

export function usePreview<T>(key: string | null, load: (key: string) => Promise<T>) {
  // The answer, with the key it was for: an answer to older values is ignored.
  const [answer, setAnswer] = useState<{ key: string; preview: T | null } | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      load(key)
        .then((preview) => !cancelled && setAnswer({ key, preview }))
        .catch(() => !cancelled && setAnswer({ key, preview: null }));
    }, WAIT_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, load]);

  const current = key && answer?.key === key ? answer : null;
  return { preview: current?.preview ?? null, checking: !!key && !current, failed: !!current && !current.preview };
}
