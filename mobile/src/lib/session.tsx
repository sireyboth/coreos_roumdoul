// Who is signed in. Wraps the whole app (src/app/_layout.tsx); screens read it with useSession().
//
// On start: read the saved token → ask /me → signed in, or back to sign-in if the token is dead.
// After that /me is asked again quietly whenever the app comes back to the screen (and from Home,
// see recheck), so a role or module an admin changed shows within seconds, without a restart.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { clearCache } from '@/hooks/use-load';
import { api, ApiError, type Credentials, type MeResponse } from '@/lib/api';
import { setAuthToken, setUnauthorizedHandler } from '@/lib/api/client';
import { getItem, setItem } from '@/lib/storage';

const TOKEN_KEY = 'business_os_token';

type Session = {
  /** null while loading or when signed out. */
  me: MeResponse | null;
  isLoading: boolean;
  signIn: (credentials: Credentials) => Promise<void>;
  signOut: () => Promise<void>;
  /** Ask /me again, e.g. after changing your photo. */
  refreshMe: () => Promise<void>;
  /**
   * Quietly ask /me again for permissions and modules an admin may have changed. Never throws;
   * at most once every few seconds, so Home calling it on every visit costs almost nothing.
   */
  recheck: () => void;
};

/** Two checks closer together than this are one check. */
const RECHECK_GAP_MS = 5000;

/** Same answer as before: keep the old object, so screens don't redraw for nothing. */
const keepIfSame = (next: MeResponse) => (prev: MeResponse | null) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next);

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [isLoading, setLoading] = useState(true);

  const forget = useCallback(async () => {
    setAuthToken(null);
    // The next person on this phone must never see the last one's data.
    clearCache();
    setMe(null);
    await setItem(TOKEN_KEY, null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void forget());
    (async () => {
      const saved = await getItem(TOKEN_KEY);
      if (saved) {
        setAuthToken(saved);
        try {
          setMe(await api.me());
        } catch (err) {
          // A dead token signs out; a network error keeps the token for next time.
          if (err instanceof ApiError && err.status === 401) await forget();
        }
      }
      setLoading(false);
    })();
    return () => setUnauthorizedHandler(null);
  }, [forget]);

  const signIn = useCallback(async (credentials: Credentials) => {
    const { token } = await api.login(credentials);
    setAuthToken(token);
    await setItem(TOKEN_KEY, token);
    setMe(await api.me());
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Signing out locally still works when the server can't be reached.
    }
    await forget();
  }, [forget]);

  const refreshMe = useCallback(async () => {
    setMe(await api.me());
  }, []);

  const signedIn = me !== null;
  const lastCheck = useRef(0);
  const recheck = useCallback(() => {
    if (!signedIn || Date.now() - lastCheck.current < RECHECK_GAP_MS) return;
    lastCheck.current = Date.now();
    api
      .me()
      .then((next) => setMe(keepIfSame(next)))
      // Offline or a server hiccup: keep what we have and try next time. A dead token (401)
      // already signs out through the unauthorized handler.
      .catch(() => undefined);
  }, [signedIn]);

  // Back from another app, or the phone unlocked: check again.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') recheck();
    });
    return () => subscription.remove();
  }, [recheck]);

  const value = useMemo(() => ({ me, isLoading, signIn, signOut, refreshMe, recheck }), [me, isLoading, signIn, signOut, refreshMe, recheck]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>');
  return session;
}
