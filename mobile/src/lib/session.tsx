// Who is signed in. Wraps the whole app (src/app/_layout.tsx); screens read it with useSession().
//
// On start: read the saved token → ask /me → signed in, or back to sign-in if the token is dead.
// No answer (offline, server down) is not a sign-out: `unreachable` shows a "can't connect" page
// that keeps trying, and the app opens as soon as the server answers.
// After that /me is asked again quietly whenever the app comes back to the screen (and from Home,
// see recheck), so a role or module an admin changed shows within seconds, without a restart.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { clearCache } from '@/hooks/use-load';
import { api, ApiError, type Credentials, type MeResponse } from '@/lib/api';
import { setAuthToken, setUnauthorizedHandler } from '@/lib/api/client';
import { forgetPush } from '@/lib/push';
import { getItem, setItem } from '@/lib/storage';

const TOKEN_KEY = 'business_os_token';

type Session = {
  /** null while loading or when signed out. */
  me: MeResponse | null;
  isLoading: boolean;
  /** Signed in on this phone, but the server couldn't be asked who it is yet. */
  unreachable: boolean;
  /** Ask the server again, from the "can't connect" page. Never throws. */
  reconnect: () => Promise<void>;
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
/** How often the "can't connect" page tries again by itself. */
const RECONNECT_MS = 10_000;

/** Same answer as before: keep the old object, so screens don't redraw for nothing. */
const keepIfSame = (next: MeResponse) => (prev: MeResponse | null) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next);

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [unreachable, setUnreachable] = useState(false);
  // One try at a time, whoever asks: the button, the timer or coming back to the app.
  const connecting = useRef<Promise<void> | null>(null);

  const forget = useCallback(async () => {
    setAuthToken(null);
    // The next person on this phone must never see the last one's data.
    clearCache();
    setMe(null);
    setUnreachable(false);
    await setItem(TOKEN_KEY, null);
  }, []);

  const connect = useCallback(async () => {
    const saved = await getItem(TOKEN_KEY);
    if (!saved) return;
    setAuthToken(saved);
    try {
      const next = await api.me();
      // Signed out while waiting for the answer: stay signed out.
      if ((await getItem(TOKEN_KEY)) !== saved) return;
      setMe(next);
      setUnreachable(false);
    } catch (err) {
      // A dead token signs out; anything else keeps the token and tries again.
      if (err instanceof ApiError && err.status === 401) await forget();
      else if ((await getItem(TOKEN_KEY)) === saved) setUnreachable(true);
    }
  }, [forget]);

  const reconnect = useCallback(() => {
    connecting.current ??= connect().finally(() => {
      connecting.current = null;
    });
    return connecting.current;
  }, [connect]);

  useEffect(() => {
    setUnauthorizedHandler(() => void forget());
    void reconnect().finally(() => setLoading(false));
    return () => setUnauthorizedHandler(null);
  }, [forget, reconnect]);

  useEffect(() => {
    if (!unreachable) return;
    const timer = setInterval(() => void reconnect(), RECONNECT_MS);
    return () => clearInterval(timer);
  }, [unreachable, reconnect]);

  const signIn = useCallback(async (credentials: Credentials) => {
    const { token } = await api.login(credentials);
    setAuthToken(token);
    await setItem(TOKEN_KEY, token);
    setMe(await api.me());
  }, []);

  const signOut = useCallback(async () => {
    let told = true;
    try {
      await api.logout();
    } catch {
      // Signing out locally still works when the server can't be reached.
      told = false;
    }
    forgetPush(told);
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
      if (state !== 'active') return;
      if (unreachable) void reconnect();
      else recheck();
    });
    return () => subscription.remove();
  }, [recheck, reconnect, unreachable]);

  const value = useMemo(() => ({ me, isLoading, unreachable, reconnect, signIn, signOut, refreshMe, recheck }), [me, isLoading, unreachable, reconnect, signIn, signOut, refreshMe, recheck]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>');
  return session;
}
