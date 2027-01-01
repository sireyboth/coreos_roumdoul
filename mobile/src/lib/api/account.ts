// Signing in, the signed-in user, notifications and the profile.

import { Platform } from 'react-native';

import { LONG_TIMEOUT_MS, request } from './client';
import type { PickedFile } from './requests';

/** Email for admins; company code + employee ID for staff (same as the web sign-in). */
export type Credentials =
  | { email: string; password: string }
  | { company: string; employee_id: string; password: string };

export type LoginResponse = {
  token: string;
  user: { id: number; name: string; email: string | null; company_id: number | null };
};

/** The parts of /me the app uses; the web app's MeResponse has the full shape. */
export type MeResponse = {
  user: { id: number; name: string; email: string | null; login_id?: string | null; company_id: number | null };
  roles: string[];
  permissions: string[];
  // photo_url: a short-lived signed link, relative to the API (see photoUrl()).
  employee: { id: number; name: string; nickname?: string | null; photo_url?: string | null } | null;
  company: { id: number; name: string; slug: string; status: string; trial_ends_at: string | null } | null;
  modules?: Record<string, boolean>;
};

/** Your own work details (GET /profile/employee): no salary, bank or identity documents. */
export type MyEmployee = {
  id: number;
  name: string;
  name_km: string | null;
  nickname: string | null;
  employee_code: string | null;
  photo_url: string | null;
  phone: string | null;
  job_title: string | null;
  branch: string | null;
  department: string | null;
  team: string | null;
  manager: { name: string; photo_url: string | null } | null;
  employment_status: string;
  hire_date: string | null;
  /** on = still on probation, passed = it ended (or HR passed them early), none = never set. */
  probation: { state: 'on' | 'passed' | 'none'; end_date: string | null };
};

/** The server refuses bigger photos (EmployeePhotoService::RULES); the app checks first. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type Notification = {
  id: number;
  type: string;
  /** employee_id: whose request or attendance it is; request_id: which request, on request alerts. */
  data: { title: string; body?: string; employee_id?: number; request_id?: number };
  /** Where it points in the web app, if anywhere. */
  link: string | null;
  actor: string | null;
  read_at: string | null;
  /** Someone already acted on what it's about: "approved" / "rejected". */
  resolution: string | null;
  created_at: string;
};

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export const accountApi = {
  login: (credentials: Credentials) =>
    request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  me: () => request<MeResponse>('/me'),
  logout: () => request<{ message: string }>('/auth/logout', { method: 'POST' }),
  // Answers how to use the system. Limited per person and per company each day by the server.
  askAssistant: (question: string, history: ChatMessage[]) =>
    request<{ answer: string; status: 'answered' | 'off_topic' | 'unknown' }>('/ai/assistant', {
      timeoutMs: LONG_TIMEOUT_MS,
      method: 'POST',
      body: JSON.stringify({ question, history }),
    }),
  notifications: {
    list: () => request<Notification[]>('/notifications'),
    unreadCount: () => request<{ count: number; latest_id: number | null }>('/notifications/unread-count'),
    markAsRead: (id: number) => request<void>(`/notifications/${id}/read`, { method: 'POST' }),
    markAllAsRead: () => request<void>('/notifications/read-all', { method: 'POST' }),
  },
  // This phone gets your alerts as push notifications, until this sign-in ends.
  registerDevice: (push_token: string, platform: 'ios' | 'android') =>
    request<void>('/push/devices', { method: 'POST', body: JSON.stringify({ push_token, platform }) }),
  profile: {
    employee: () => request<MyEmployee>('/profile/employee'),
    // Your own photo; the server redraws it as a small square.
    uploadPhoto: async (file: PickedFile) => {
      const body = new FormData();
      if (Platform.OS === 'web') {
        // The browser preview hands back a blob: link; a browser's FormData needs the file itself.
        body.append('photo', await (await fetch(file.uri)).blob(), file.name);
      } else {
        // React Native reads { uri, name, type } as a file; the DOM types don't know that shape.
        body.append('photo', file as unknown as Blob);
      }
      return request<{ photo_url: string | null }>('/profile/photo', { method: 'POST', body });
    },
    // Name and email of the account, and the nickname on your own employee record. Replacing an
    // email you already have needs current_password; the server says so in a 422 if missing.
    update: (data: { name: string; email: string | null; nickname: string | null; current_password?: string }) =>
      request<{ id: number; name: string; email: string | null; login_id: string | null; nickname: string | null }>('/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    updatePassword: (data: { current_password: string; password: string; password_confirmation: string }) =>
      request<{ message: string }>('/profile/password', { method: 'PUT', body: JSON.stringify(data) }),
  },
};
