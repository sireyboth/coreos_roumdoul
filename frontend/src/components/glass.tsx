"use client";

import { usePathname } from "next/navigation";

// Glass theme pieces (tokens and the glass-surface / mesh-coffee / press
// utilities live in globals.css). The phone home screen draws the warm mesh
// behind everything; the floating header and tab bar are glass on every page.

/** True while the phone home screen is showing — the only page with the mesh behind it. */
export function useGlass(): boolean {
  return usePathname() === "/dashboard/home";
}


/**
 * The static warm mesh the glass sits on, fixed to the screen like a phone
 * wallpaper and behind everything (-z-10) — the shell around it must be
 * transparent for it to show.
 */
export function GlassBackdrop() {
  return <div aria-hidden className="mesh-coffee pointer-events-none fixed inset-0 -z-10" />;
}
