// Give many people the same day(s) off (components/dashboard/schedules/bulk-day-off-dialog.tsx).
// The employee picker and range problems reuse schedules.bulk.*.

export const bulkDayOff = {
  // ── Header ────────────────────────────────────────────────────────
  button: "Add days off",
  title: "Add days off",
  desc: "Give several people the same day off, for example a team after an event. If the whole company is off, add a holiday instead.",

  // ── Dates & reason ────────────────────────────────────────────────
  dates: "Dates",
  oneDayHint: "For one day, set both dates the same.",
  reason: "Reason (optional)",
  reasonPlaceholder: "e.g. After the year-end party",

  // ── Preview ───────────────────────────────────────────────────────
  previewPick: "Pick at least one employee to see what will be added.",
  willAddOne: "{n} day off will be added",
  willAddMany: "{n} days off will be added",

  // ── Skipped days ──────────────────────────────────────────────────
  skipped: {
    alreadyOff: "{n} already off",
    rostered: "{n} on the roster that day",
    holiday: "{n} on holidays",
    left: "{n} for people who have left",
    paid: "{n} already paid",
  },

  // ── Footer & messages ─────────────────────────────────────────────
  addOne: "Add {n} day off",
  addMany: "Add {n} days off",
  addedOne: "{n} day off added",
  addedMany: "{n} days off added",
};
