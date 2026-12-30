// The HTTP client every API file uses: base URL, token, headers and errors.
// It shares nothing with the client app: its own storage name, and nothing cached.
import { currentLang, translate } from "@/lib/i18n";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");

const TOKEN_KEY = "coreos_platform_admin_token";
/** Sent when the API refuses the token; the session gate goes back to the login page. */
export const SIGNED_OUT_EVENT = "platform-signed-out";

export const getToken = () => (typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY));
export const setToken = (token: string) => window.localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => window.localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** For searching the server logs. */
    public requestId?: string,
    /** Each refused field's reasons (422). */
    public errors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

export type Paginated<T> = { data: T[]; total: number; current_page: number; last_page: number };

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/platform${path}`, {
      ...options,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Accept-Language": currentLang(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ApiError(0, translate(currentLang(), "common.unreachable", { url: API_URL }));
  }

  // An expired or revoked sign-in: back to the login page.
  if (res.status === 401 && token) {
    clearToken();
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.message ?? translate(currentLang(), "common.failed"), body.request_id, body.errors);
  }

  return res.status === 204 ? (undefined as T) : res.json();
}
