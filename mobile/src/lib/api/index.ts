// Everything the app imports from "@/lib/api". One file per module, like the web app:
// add a module (e.g. sales.ts) with its types and a `salesApi` object, then add it below.

import { accountApi } from './account';
import { attendanceApi } from './attendance';
import { organizationApi } from './organization';
import { payrollApi } from './payroll';
import { requestsApi } from './requests';
import { schedulesApi } from './schedules';

export { API_URL, ApiError, photoUrl, setLanguage } from './client';
export * from './account';
export * from './attendance';
export * from './organization';
export * from './payroll';
export * from './requests';
export * from './schedules';

export const api = {
  ...accountApi,
  ...attendanceApi,
  ...organizationApi,
  ...payrollApi,
  ...requestsApi,
  ...schedulesApi,
};
