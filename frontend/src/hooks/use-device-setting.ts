"use client";

import { useCallback, useSyncExternalStore } from "react";

// A small choice the person made on this device (sidebar minimized, which menu
// groups are folded…), kept in localStorage as JSON. Same idea as useSavedOrder:
// every component using the same key sees a change at once, and other tabs follow.
//
//   const [collapsed, setCollapsed] = useDeviceSetting("sidebar.collapsed", false);

const EVENT = "device-setting-change";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** A saved value that no longer parses, or has another type, counts as never saved. */
function parse<T>(raw: string | null, fallback: T): T {
  if (raw === null) return fallback;
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === typeof fallback && Array.isArray(value) === Array.isArray(fallback) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * @param key where to keep it on this device
 * @param fallback the value until the person changes it — keep it stable (a constant), it is also what the server renders
 */
export function useDeviceSetting<T>(key: string, fallback: T): [T, (next: T) => void] {
  // The raw string is the snapshot: it compares by value, so reading never loops.
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null, // The server has no localStorage: render the fallback, then swap in.
  );
  const value = parse(raw, fallback);

  const set = useCallback(
    (next: T) => {
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Private mode etc. — nothing can be saved, so the old value stays.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );

  return [value, set];
}
