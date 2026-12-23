// The employee's calendar days for one or more months, as one map by date.
// A week can cross into the next month, so the week views ask for both months.
import { useCallback, useMemo } from 'react';

import { useLoad } from '@/hooks/use-load';
import { api, type CalendarDay, type CalendarMonth } from '@/lib/api';

export function useCalendar(months: string[]) {
  // A string, so the load function only changes when the months really change.
  const key = [...new Set(months)].sort().join(',');
  const load = useCallback(() => Promise.all(key.split(',').map((month) => api.calendar.month(month))), [key]);
  const state = useLoad<CalendarMonth[]>(load, `calendar:${key}`);

  const days = useMemo(() => {
    const map = new Map<string, CalendarDay>();
    state.data?.forEach((month) => month.days.forEach((day) => map.set(day.date, day)));
    return map;
  }, [state.data]);

  return { ...state, days, months: state.data, today: state.data?.[0]?.today ?? null };
}
