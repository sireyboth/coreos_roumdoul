// Shared calendar labels and the day dialog (components/dashboard/schedules/calendar-shared.tsx).
// Weekdays: t(`calendar.shared.weekday.short.${WEEKDAY_KEYS[d.getDay()]}`).

export const shared = {
  // ── Weekdays ──────────────────────────────────────────────────────
  weekday: {
    short: { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" },
    min: { sun: "Su", mon: "Mo", tue: "Tu", wed: "We", thu: "Th", fri: "Fr", sat: "Sa" },
    full: { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" },
  },

  // ── What kind of day it is (legend & badges) ──────────────────────
  dayType: {
    work: "Work day",
    holiday: "Holiday",
    day_off: "Day off",
    weekly_off: "Weekly day off",
    leave: "On leave",
    none: "Nothing planned",
  },

  // ── How the day went ──────────────────────────────────────────────
  attendance: {
    present: "Present",
    late: "Late",
    incomplete: "Missing a scan",
    absent: "Absent",
    worked: "Worked",
  },

  // ── Half-day leave & legend extras ────────────────────────────────
  halfDay: "½ {type} · {part}",
  morning: "morning",
  afternoon: "afternoon",
  halfDayLegend: "Half-day leave",
  overtimePlanned: "Overtime planned",
  silDay: "Sil day",
  silDayLegend: "Sil day (ថ្ងៃសីល)",

  // ── Day dialog ────────────────────────────────────────────────────
  dialog: {
    silNote: "ថ្ងៃសីល · Buddhist observance day",
    notInList: "A Cambodian holiday, but not in your company's holiday list, so it doesn't change anyone's schedule.",
    importLink: "Import it from Holidays",
    leavePart: "{type} ({part})",
    overrideSource: "A one-off change on the roster for this day",
    usualSource: "Their usual work schedule",
    atLocation: " · at {location}",
    onHoliday: " · on the {holiday} holiday",
    scans: "Scans:",
    worked: "Worked {time}",
    late: " · {n} min late",
    early: " · left {n} min early",
    overtime: " · {time} overtime",
    markOffLabel: "Mark {name} as off this day",
    reasonPlaceholder: "Reason (optional) — e.g. Sick, Family",
    markOff: "Mark as day off",
    removing: "Removing…",
    removeOff: "Remove this day off",
    rosterOverride: "To change or remove this day's change, use the ",
    rosterNone: "They have no work schedule on this date. Assign one from their profile or Work Schedules, or set this one day on the ",
    rosterWork: "To give them different hours on just this day, use the ",
    roster: "Roster",
    rosterEnd: ".",
    added: "Day off added",
    removed: "Day off removed",
  },

  // ── Overtime on one day (day dialog) ──────────────────────────────
  overtime: {
    title: "Overtime for {name} this day",
    schedule: "Work schedule",
    note: "Note",
    notePlaceholder: "Optional — e.g. Stock count",
    hintOffDay: "Every hour worked this day counts as overtime.",
    hintWorkDay: "Their normal hours stay the same; only time worked beyond them counts as overtime.",
    groupExtraTime: "Only the extra time is overtime",
    groupWholeDay: "The whole day is overtime",
    wholeDayTitle: "The whole day becomes overtime",
    wholeDayText:
      "Every hour worked is paid as overtime at the day-off rate. A monthly salary isn't reduced, so they get both. They have no set hours this day, so they can't be late or absent.",
    extraTimeMissing: "To count only the extra time, create a schedule with hours and overtime on in",
    needsApproval: "A manager approves it before it counts.",
    autoApproved: "It counts without approval.",
    noneOffDay: "No overtime-only work schedule yet (one with no hours and overtime on). Create one in",
    noneWorkDay: "No work schedule with hours and overtime on yet. Create one in",
    schedulesLink: "Work Schedules",
    add: "Add overtime",
    added: "Overtime added",
    planned: "Overtime planned on the roster: {schedule}",
    remove: "Remove overtime",
    removeTitle: "Remove overtime?",
    removeText:
      "Remove the overtime for {name} on {date}? The day goes back to their usual schedule, so overtime worked that day may no longer count.",
    removed: "Overtime removed",
  },
};
