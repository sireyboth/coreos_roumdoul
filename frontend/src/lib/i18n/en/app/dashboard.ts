// Overview dashboard (app/dashboard/page.tsx). Greetings reuse home.greeting.

export const dashboard = {
  // ── Header ────────────────────────────────────────────────────────
  hero: {
    checkInOut: "Check in / out",
    overview: "Business overview",
    updated: "Updated {time}",
    refresh: "Refresh",
  },

  // ── Headline numbers (people who don't manage attendance) ─────────
  kpi: {
    checkedIn: "Checked in today",
    checkedInHint: "People who scanned today",
    employees: "Employees",
    employeesHint: "On your team",
    branches: "Branches",
    branchesHint: "Active locations",
    corrections: "Pending corrections",
    correctionsHint: "Waiting for review",
    overtime: "Overtime to review",
    overtimeHint: "Waiting for approval",
  },

  // ── Today against the schedule ────────────────────────────────────
  today: {
    title: "Today",
    description: "Everyone with working hours today, against their schedule",
    inOf: "{n} of {total} in",
    onTime: "On time",
    late: "Late",
    notCheckedIn: "Not checked in",
    notStarted: "Shift not started",
    onLeave: "On leave",
    off: "Day off",
    unscheduled: "No schedule",
    nobody: "No one has working hours today.",
    missingTitle: "Not checked in",
    missingHint: "Shift has started, no scan yet",
    allIn: "Everyone due so far has checked in.",
    shiftAt: "Shift {time}",
    lateTitle: "Late today",
    lateHint: "Most minutes late first",
    noLate: "No one is late today.",
    lateBy: "{n} min",
    inAt: "In {time}",
    more: "+{n} more",
    open: "Open attendance",
  },

  // ── Waiting on the owner ──────────────────────────────────────────
  attention: {
    title: "Needs your attention",
    description: "Decisions and fixes waiting on you",
    clear: "All caught up. Nothing is waiting on you.",
    requests: "Requests to approve",
    corrections: "Attendance corrections",
    overtime: "Overtime to review",
    unscheduled: "People with no schedule today",
    probation: "Probation ending within {n} days",
    birthdays: "Birthdays in the next 7 days",
    payroll: "Pay runs to approve",
  },

  // ── The month so far ──────────────────────────────────────────────
  month: {
    title: "This month",
    description: "{from} – {to}, compared with the same days last month",
    attendanceRate: "Attendance rate",
    attendanceHint: "Days present out of days expected",
    onTimeRate: "On-time rate",
    onTimeHint: "Arrivals within the grace period",
    lateArrivals: "Late arrivals",
    lateMinutes: "{n} min late in total",
    leaveTaken: "Leave taken",
    leaveHint: "Approved leave, in days",
    vs: "vs {date}",
    points: "{n} pts",
    days: "{n} days",
    chartTitle: "Attendance by day",
    chartDescription: "People on time, late and absent each day",
    chartEmpty: "No attendance recorded this month yet.",
    onTime: "On time",
    late: "Late",
    absent: "Absent",
    topLateTitle: "Most often late",
    topLateDescription: "Late arrivals this month",
    topLateEmpty: "No one has been late this month.",
    topLateDays: "{n} times",
    topLateMinutes: "{n} min in total",
  },

  // ── The team ──────────────────────────────────────────────────────
  people: {
    title: "Team",
    description: "Headcount and movement this month",
    active: "Active employees",
    probation: "On probation",
    joined: "Joined",
    left: "Left",
    thisMonth: "This month",
    byBranch: "By branch",
    noBranch: "No branch",
    people: "People",
    open: "Open employees",
  },

  // ── Payroll ───────────────────────────────────────────────────────
  payroll: {
    title: "Payroll",
    description: "Latest pay month: {month}",
    none: "No pay runs yet.",
    net: "Net pay",
    employerCost: "Total cost to the company",
    paid: "People paid",
    vs: "vs {month}",
    runs: "Pay runs",
    open: "Open payroll",
  },

  // ── Recent check-ins ──────────────────────────────────────────────
  recent: {
    title: "Recent check-ins",
    description: "Latest attendance activity",
    viewAll: "View all",
    empty: "No attendance recorded yet.",
    late: "{n}m late",
  },
};
