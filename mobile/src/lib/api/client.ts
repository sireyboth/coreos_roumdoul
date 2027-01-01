// The HTTP client every API module uses: base URL, token, headers and errors.
// Same contract as the web app's frontend/src/lib/api/client.ts, but on /api/v1.
import { en } from '@/lib/i18n/en';
import { km } from '@/lib/i18n/km';

/** Set in mobile/.env — see .env.example. On a real phone this is your Mac's Wi-Fi IP, never localhost. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000').replace(/\/+$/, '');
const API_BASE = `${API_URL}/api/v1`;

/**
 * The server signs photo and file links relative to itself ("/api/employees/5/photo?signature=…"),
 * so the web app can load them from its own address. The phone needs the full address.
 */
export function photoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return /^https?:\/\//.test(path) ? path : `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

let token: string | null = null;
let language: 'en' | 'km' = 'en';

/** The session sets this after sign-in / on start; every request then sends it. */
export function setAuthToken(value: string | null) {
  token = value;
}

/** Server messages (errors, "Password updated.") come back in this language. */
export function setLanguage(value: 'en' | 'km') {
  language = value;
}

/**
 * Every API error has the same shape: { message, code, request_id } (+ errors on 422).
 * Show `message`; branch on `code`; quote `requestId` when reporting a problem —
 * it finds the exact request in the server logs.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors?: Record<string, string[]>,
    public code?: string,
    public requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Called when the server says the token is no longer valid (expired, signed out elsewhere). */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

/** A phone can wait forever on a dead connection, so the app gives up by itself. */
const TIMEOUT_MS = 15_000;
/** Sending a photo on a slow connection, or waiting for the assistant to write an answer. */
export const LONG_TIMEOUT_MS = 60_000;

type Options = RequestInit & { timeoutMs?: number };

export async function request<T>(path: string, { timeoutMs, ...options }: Options = {}): Promise<T> {
  const controller = new AbortController();
  // Runs until the whole answer is read: a connection can also die halfway through it.
  const timer = setTimeout(() => controller.abort(), timeoutMs ?? (options.body instanceof FormData ? LONG_TIMEOUT_MS : TIMEOUT_MS));
  try {
    return await send<T>(path, options, controller.signal);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const text = (language === 'km' ? km : en).common;
    if (controller.signal.aborted) throw new ApiError(0, text.tooSlow, undefined, 'timeout');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function send<T>(path: string, options: RequestInit, signal: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal,
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        Accept: 'application/json',
        'Accept-Language': language,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (err) {
    if (signal.aborted) throw err; // Took too long: request() says so.
    // No response at all: server down, wrong address, or no network. While developing, the
    // usual cause is EXPO_PUBLIC_API_URL still pointing at localhost (= the phone itself).
    if (__DEV__) console.warn(`No answer from ${API_URL}`);
    throw new ApiError(0, (language === 'km' ? km : en).common.cantReach, undefined, 'network_error');
  }

  if (!res.ok) {
    const body = await res.json().catch((err: unknown) => {
      if (signal.aborted) throw err;
      return {};
    });
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(
      res.status,
      body.message ?? `Request failed (${res.status})`,
      body.errors,
      body.code,
      body.request_id ?? res.headers.get('X-Request-Id') ?? undefined,
    );
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}
