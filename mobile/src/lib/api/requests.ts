// Leave: types, balances and the employee's own requests. Same endpoints and shapes as the
// web app's frontend/src/lib/api/requests.ts, trimmed to what an employee needs.

import { Platform } from 'react-native';

import { request } from './client';

export type DayPart = 'full' | 'am' | 'pm';

export type LeaveType = {
  id: number;
  code: string;
  name: string;
  name_km: string | null;
  /** 0 unpaid, 50 half pay, 100 full pay. */
  pay_percent: number;
  requires_balance: boolean;
  allow_half_day: boolean;
  /** A file is needed for requests of at least this many days (1 = always); null = never. */
  attachment_from_days: number | null;
  /** Staff may ask for it on a day that has passed (sick leave reported afterwards). Older servers leave it out. */
  allow_past_dates?: boolean;
  is_active: boolean;
};

/** Worked out by the server: earned + adjustments − used − pending. */
export type LeaveBalance = {
  leave_type: { id: number; code: string; name: string; name_km: string | null };
  year: number;
  earned: number;
  full_year: number;
  adjustments: number;
  used: number;
  pending: number;
  available: number;
};

export type LeaveBalances = { year: number; balances: LeaveBalance[] };

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

/** `part` is 'late' / 'early' on a late / early request, which takes no leave. */
export type RequestDate = { date: string; portion: number; part: DayPart | 'late' | 'early'; paid: boolean };

/** What a late / early request asks for: the time (HH:MM) and how many minutes that is. */
export type LateEarlyDetails = { kind: 'late' | 'early'; time: string; minutes: number };

export type EmployeeRequest = {
  id: number;
  type: 'leave' | 'late_early';
  /** In words, in the app's language: "Annual leave", "Late arrival". */
  label: string;
  /** Only on late / early requests. */
  details?: LateEarlyDetails | null;
  status: RequestStatus;
  leave_type: { id: number; code: string; name: string; name_km: string | null; pay_percent: number } | null;
  start_date: string;
  end_date: string;
  day_part: DayPart;
  days: number;
  dates: RequestDate[];
  reason: string | null;
  attachments: { id: number; name: string; mime: string; size: number; url: string }[];
  created_at: string | null;
  waiting_on: { id: number; name: string } | null;
  decided_by: { id: number; name: string } | null;
  decided_at: string | null;
  decision_notes: string | null;
  cancelled_by: { id: number; name: string } | null;
  cancel_reason: string | null;
  can: { cancel: boolean };
};

export type LeaveRequestInput = {
  leave_type_id: number;
  start_date: string;
  end_date: string;
  day_part?: DayPart;
  reason?: string;
};

export type LeavePreview = {
  days: RequestDate[];
  total: number;
  /** One per calendar year the request touches; empty when the type keeps no balance. */
  balances: (LeaveBalance & { after: number })[];
  attachment_required: boolean;
  /** Field → message: anything that would stop it being sent, in the app's language. */
  problems: Record<string, string>;
};

/** Permission to arrive late or leave early on one work day. */
export type LateEarlyInput = { date: string; kind: 'late' | 'early'; time: string; reason?: string };

export type LateEarlyPreview = {
  /** The usual start (late) or end (early) that day, HH:MM; null when the day itself is the problem. */
  expected: string | null;
  minutes: number;
  used_this_month: number;
  /** null = no limit. */
  monthly_limit: number | null;
  problems: Record<string, string>;
};

/** A photo picked on the phone, sent as a file (React Native's FormData takes { uri, name, type }). */
export type PickedFile = { uri: string; name: string; type: string };

const lateEarlyFields = ({ date, ...rest }: LateEarlyInput) => ({ ...rest, type: 'late_early', start_date: date, end_date: date });

async function sendForm(data: Record<string, string | number | undefined>, file?: PickedFile | null) {
  const body = new FormData();
  Object.entries(data).forEach(([key, value]) => {
    if (value !== undefined && value !== '') body.append(key, String(value));
  });
  if (file) {
    if (Platform.OS === 'web') {
      // The browser preview hands back a blob: link; a browser's FormData needs the file itself.
      body.append('attachment', await (await fetch(file.uri)).blob(), file.name);
    } else {
      // React Native reads { uri, name, type } as a file; the DOM types don't know that shape.
      body.append('attachment', file as unknown as Blob);
    }
  }
  return request<EmployeeRequest>('/requests', { method: 'POST', body });
}

export const requestsApi = {
  leave: {
    types: () => request<LeaveType[]>('/leave-types'),
    balances: () => request<LeaveBalances>('/leave-balances'),
  },
  requests: {
    // scope=mine: requests about me. The server caps the page at 500.
    mine: () =>
      request<{ data: EmployeeRequest[] }>('/requests?scope=mine&per_page=100').then((page) => page.data),
    get: (id: number) => request<EmployeeRequest>(`/requests/${id}`),
    preview: (data: LeaveRequestInput) =>
      request<LeavePreview>('/requests/preview', { method: 'POST', body: JSON.stringify(data) }),
    // Multipart, so a document can go with it.
    create: (data: LeaveRequestInput, file?: PickedFile | null) => sendForm(data, file),
    previewLateEarly: (data: LateEarlyInput) =>
      request<LateEarlyPreview>('/requests/preview', { method: 'POST', body: JSON.stringify(lateEarlyFields(data)) }),
    createLateEarly: (data: LateEarlyInput, file?: PickedFile | null) => sendForm(lateEarlyFields(data), file),
    /** is_active: false = the company turned late / early requests off. */
    lateEarlySettings: () => request<{ is_active: boolean }>('/request-settings/late_early'),
    cancel: (id: number) =>
      request<EmployeeRequest>(`/requests/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: null }) }),
  },
};
