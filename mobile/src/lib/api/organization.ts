// People in the company: colleagues, birthdays and your own ID card. Same endpoints as the web
// app's frontend/src/lib/api/organization.ts, trimmed to what the phone reads.

import { request } from './client';

type Named = { id: number; name: string } | null;

export type Colleague = {
  id: number;
  name: string;
  name_km?: string | null;
  nickname?: string | null;
  job_title: string | null;
  phone: string | null;
  email: string | null;
  photo_url?: string | null;
  employment_status: string;
  department?: Named;
  branch: Named;
  /** Only when one person is loaded (colleagues.get), not in the list. */
  manager?: Named;
};

/** Day and month only: the server never sends the year, so never anyone's age. */
export type Birthday = {
  employee: { id: number; name: string; job_title: string | null; photo_url: string | null; branch: Named; department: Named };
  month: number;
  day: number;
  /** Next time it comes round (today counts), as "YYYY-MM-DD". */
  next_date: string;
  days_until: number;
};

export type IdCard = {
  company: string;
  /** Two short lines beside the company name. */
  tagline: string[];
  name: string;
  job_title: string | null;
  department: string | null;
  employee_code: string | null;
  hire_date: string | null;
  photo_url: string | null;
  contacts: string[];
  /** One string per row, "1" = dark. */
  qr: string[];
};

type Page<T> = { data: T[]; current_page: number; last_page: number };

/** People who no longer work here (Employee::LEFT_STATUSES on the server); the list still holds them for HR. */
const LEFT = ['resigned', 'terminated', 'contract_ended', 'retired'];

/** Everyone, in the company's own order. The server sends at most 500 at a time. */
async function allColleagues(): Promise<Colleague[]> {
  const people: Colleague[] = [];
  for (let page = 1, last = 1; page <= last; page++) {
    const answer = await request<Page<Colleague>>(`/employees?per_page=500&page=${page}`);
    people.push(...answer.data);
    last = answer.last_page;
  }
  return people.filter((person) => !LEFT.includes(person.employment_status));
}

export const organizationApi = {
  colleagues: {
    all: allColleagues,
    get: (id: number) => request<Colleague>(`/employees/${id}`),
  },
  birthdays: () => request<{ today: string; data: Birthday[] }>('/birthdays'),
  idCard: {
    // The server only opens your own card, unless you manage employees.
    get: (employeeId: number) => request<IdCard>(`/employees/${employeeId}/card/data`),
  },
};
