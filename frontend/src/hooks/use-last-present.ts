import { useState } from "react";

/**
 * Keep showing a dialog's record while it animates closed.
 *
 * Pages often open a dialog with "the thing being edited" and close it by
 * setting that back to null. The drawer then slides out for 0.3s with nothing
 * to show: the title loses its name, or a `key` based on it remounts the
 * dialog at once and the animation never plays. This hook returns:
 *
 * - `shown`: the value, or the last non-null one while it is null (closing);
 * - `opens`: goes up each time a value is (re)opened, for the dialog's `key`,
 *   so every opening starts fresh, even for the same record twice in a row.
 *
 *   const login = useLastPresent(loginFor);
 *   <CreateLoginDialog key={login.opens} employee={login.shown} open={loginFor !== null} … />
 */
export function useLastPresent<T>(value: T | null): { shown: T | null; opens: number } {
  const [state, setState] = useState({ prev: value, last: value, opens: 0 });

  // Updated while rendering (not in an effect), so the stale value never shows.
  if (value !== state.prev) {
    setState({
      prev: value,
      last: value ?? state.last,
      opens: value !== null ? state.opens + 1 : state.opens,
    });
  }

  return { shown: value ?? state.last, opens: state.opens };
}
