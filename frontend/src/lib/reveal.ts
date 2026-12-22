import type { MouseEvent } from "react";
import { flushSync } from "react-dom";

/**
 * Runs `change` (a theme or language switch) with the new look growing as a
 * circle from the clicked button. Uses the browser's View Transitions API: it
 * takes a picture of the old page, `change` runs, then CSS ("theme-reveal" in
 * globals.css) grows the new page from a small circle.
 * Browsers without the API, and people who asked their system for less
 * motion, get the instant switch.
 */
export function revealFrom(event: MouseEvent<HTMLElement>, change: () => void) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduceMotion) {
    change();
    return;
  }

  // Where the circle starts, and how big it must grow to cover the far corner.
  const x = event.clientX;
  const y = event.clientY;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.style.setProperty("--reveal-x", `${x}px`);
  root.style.setProperty("--reveal-y", `${y}px`);
  root.style.setProperty("--reveal-r", `${radius}px`);

  // The new page must be fully drawn before this callback ends, so React is
  // made to render at once instead of on its usual schedule.
  document.startViewTransition(() => flushSync(change));
}
