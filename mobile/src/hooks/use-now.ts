// The current time, refreshed every `everyMs` (a ticking clock or a live "working for" timer).
import { useEffect, useState } from 'react';

export function useNow(everyMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
