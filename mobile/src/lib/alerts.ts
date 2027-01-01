// Where an alert leads. Used by the Notifications screen and by tapping a push (lib/push.native.ts).
import type { Href } from 'expo-router';

/** The parts of an alert that decide it; a push carries only these, not the whole alert. */
type About = { type: string; data: { request_id?: number; employee_id?: number } };

export type Target = { label: 'notifications.seeRequest' | 'notifications.seeCorrection' | 'notifications.seeAttendance' | 'notifications.seeBirthdays'; href: Href };

/**
 * The app screen for an alert, or null. A request alert opens that request: your own, or one
 * from your team that waits on you (Approve / Reject are there). Other alerts about someone
 * else's attendance have no screen here (managers use the web app for those).
 */
export function targetOf({ type, data }: About, myEmployeeId: number | undefined): Target | null {
  if (type === 'birthday') return { label: 'notifications.seeBirthdays', href: '/birthdays' };
  if (type.startsWith('request.') && data.request_id) {
    return { label: 'notifications.seeRequest', href: { pathname: '/request/[id]', params: { id: String(data.request_id) } } };
  }
  const aboutMe = myEmployeeId !== undefined && (data.employee_id === undefined || data.employee_id === myEmployeeId);
  if (!aboutMe) return null;
  if (type.startsWith('request.')) return { label: 'notifications.seeRequest', href: '/leave' };
  if (type === 'attendance.late_warning') return { label: 'notifications.seeAttendance', href: '/attendance' };
  if (type === 'attendance.correction_decided' || type === 'attendance.correction_cancelled') return { label: 'notifications.seeCorrection', href: '/fix-scan' };
  return null;
}
