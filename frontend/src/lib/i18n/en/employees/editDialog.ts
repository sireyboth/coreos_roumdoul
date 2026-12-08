// Edit-employee modal (components/dashboard/employees/employee-edit-dialog.tsx)
// and the read-only profile sections that open it.

export const editDialog = {
  // ── Profile sections ─────────────────────────────────────────────
  editProfile: "Edit profile",
  notSet: "Not set",
  openProfile: "Open full profile",

  // ── Quick view drawer (employee-quick-view.tsx) ──────────────────
  call: "Call",
  sendEmail: "Email",
  tab: { overview: "Overview", job: "Job", personal: "Personal", pay: "Pay" },
  stat: { code: "Employee ID", tenure: "With us", salary: "Base salary", complete: "Profile" },
  // Time with the company: "2y 3m", "5m", "New".
  tenureYm: "{y}y {m}m",
  tenureY: "{y}y",
  tenureM: "{m}m",
  tenureNew: "New",
  stillMissing: "Still to fill in",
  stillMissingHint: "Tap a section to add what's missing.",

  // ── Closing with unsaved changes ─────────────────────────────────
  discardTitle: "Discard your changes?",
  discardHint: "What you typed in this window hasn't been saved yet.",
  discard: "Discard",
};
