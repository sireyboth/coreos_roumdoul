// Sidebar (components/dashboard/layout/sidebar.tsx, nav.ts) and the language switch.
// Page names here are the full ones; nav.ts has the short ones for phone tiles.

export const sidebar = {
  // ── Menu groups ───────────────────────────────────────────────────
  group: {
    overview: "Overview",
    attendance: "Attendance",
    leave: "Leave",
    schedules: "Schedules",
    payroll: "Payroll",
    finance: "Finance",
    people: "People",
    organization: "Organization",
    access: "Access",
  },

  // ── Menu items by URL — read with pageLabel(lang, href) ───────────
  items: {
    "/dashboard": "Dashboard",
    "/dashboard/attendance": "Attendance",
    "/dashboard/ranking": "Top Employees",
    "/dashboard/requests": "Leave & Requests",
    "/dashboard/calendar": "Calendar",
    "/dashboard/work-schedules": "Work Schedules",
    "/dashboard/holidays": "Holidays",
    "/dashboard/leave-policy": "Leave Policy",
    "/dashboard/attendance/status-codes": "Status Codes",
    "/dashboard/payroll": "Pay Runs",
    "/dashboard/payroll/adjustments": "Adjustments",
    "/dashboard/payroll/settings": "Payroll Settings",
    "/dashboard/finance": "Finance Overview",
    "/dashboard/finance/invoices": "Invoices",
    "/dashboard/finance/payments": "Payments",
    "/dashboard/finance/customers": "Customers",
    "/dashboard/finance/items": "Products & Services",
    "/dashboard/finance/settings": "Finance Settings",
    "/dashboard/employees": "Employees",
    "/dashboard/departments": "Departments",
    "/dashboard/teams": "Teams",
    "/dashboard/branches": "Branches",
    "/dashboard/work-locations": "Work Locations",
    "/dashboard/id-cards": "ID Cards",
    "/dashboard/birthdays": "Birthdays",
    "/dashboard/users": "Users",
    "/dashboard/roles": "Roles",
    "/dashboard/audit": "Activity Log",
    "/dashboard/telegram": "Telegram",
    "/dashboard/attendance/corrections": "Corrections",
    "/dashboard/profile": "Profile",
  },

  // ── Modules list ──────────────────────────────────────────────────
  modules: "Modules",
  modulesOn: "{n} on",
  module: {
    attendance: "Attendance",
    hr: "HR",
    payroll: "Payroll",
    finance: "Finance",
    pos: "POS",
    inventory: "Inventory",
    crm: "CRM",
    accounting: "Accounting",
  },

  // ── Account box ───────────────────────────────────────────────────
  workspace: "Workspace",
  member: "Member",
  signOut: "Sign out",
  mainMenu: "Main menu",
  collapse: "Minimize menu",
  expand: "Expand menu",

  // ── Language switch (components/language-toggle.tsx) ──────────────
  language: "Language",
};
