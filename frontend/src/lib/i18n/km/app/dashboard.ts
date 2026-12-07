import type { Dictionary } from "../../en";

// Overview dashboard (app/dashboard/page.tsx) — same keys as en/app/dashboard.ts.

export const dashboard: Dictionary["app"]["dashboard"] = {
  // ── Header ────────────────────────────────────────────────────────
  hero: {
    checkInOut: "ស្កេនចូល / ស្កេនចេញ",
    overview: "ទិដ្ឋភាពទូទៅនៃអាជីវកម្ម",
    updated: "ធ្វើបច្ចុប្បន្នភាពម៉ោង {time}",
    refresh: "ផ្ទុកឡើងវិញ",
  },

  // ── Headline numbers (people who don't manage attendance) ─────────
  kpi: {
    checkedIn: "បានចូលធ្វើការថ្ងៃនេះ",
    checkedInHint: "បុគ្គលិកដែលបានស្កេនថ្ងៃនេះ",
    employees: "បុគ្គលិក",
    employeesHint: "ក្នុងក្រុមការងាររបស់លោកអ្នក",
    branches: "សាខា",
    branchesHint: "ទីតាំងសកម្ម",
    corrections: "ការកែតម្រូវវត្តមានកំពុងរង់ចាំ",
    correctionsHint: "កំពុងរង់ចាំការពិនិត្យ",
    overtime: "ម៉ោងបន្ថែមត្រូវពិនិត្យ",
    overtimeHint: "កំពុងរង់ចាំការអនុម័ត",
  },

  // ── Today against the schedule ────────────────────────────────────
  today: {
    title: "ថ្ងៃនេះ",
    description: "បុគ្គលិកទាំងអស់ដែលមានម៉ោងធ្វើការថ្ងៃនេះ ធៀបនឹងកាលវិភាគ",
    inOf: "មកដល់ {n} នាក់ ក្នុងចំណោម {total} នាក់",
    onTime: "ទាន់ម៉ោង",
    late: "មកយឺត",
    notCheckedIn: "មិនទាន់ស្កេនចូល",
    notStarted: "មិនទាន់ដល់ម៉ោងវេន",
    onLeave: "ច្បាប់ឈប់សម្រាក",
    off: "ថ្ងៃសម្រាក",
    unscheduled: "គ្មានកាលវិភាគ",
    nobody: "ថ្ងៃនេះគ្មាននរណាម្នាក់មានម៉ោងធ្វើការទេ។",
    missingTitle: "មិនទាន់ស្កេនចូល",
    missingHint: "ដល់ម៉ោងវេនហើយ តែមិនទាន់ស្កេន",
    allIn: "អ្នកដែលដល់ម៉ោងវេនហើយ បានស្កេនចូលគ្រប់គ្នា។",
    shiftAt: "វេនម៉ោង {time}",
    lateTitle: "មកយឺតថ្ងៃនេះ",
    lateHint: "យឺតច្រើននាទីជាងគេនៅខាងលើ",
    noLate: "ថ្ងៃនេះគ្មាននរណាម្នាក់មកយឺតទេ។",
    lateBy: "{n} នាទី",
    inAt: "ចូលម៉ោង {time}",
    more: "+{n} នាក់ទៀត",
    open: "បើកវត្តមាន",
  },

  // ── Waiting on the owner ──────────────────────────────────────────
  attention: {
    title: "ត្រូវការការយកចិត្តទុកដាក់",
    description: "ការសម្រេចចិត្ត និងការកែតម្រូវដែលកំពុងរង់ចាំលោកអ្នក",
    clear: "រួចរាល់ទាំងអស់។ គ្មានអ្វីកំពុងរង់ចាំលោកអ្នកទេ។",
    requests: "សំណើត្រូវអនុម័ត",
    corrections: "ការកែតម្រូវវត្តមាន",
    overtime: "ម៉ោងបន្ថែមត្រូវពិនិត្យ",
    unscheduled: "បុគ្គលិកគ្មានកាលវិភាគថ្ងៃនេះ",
    probation: "ការសាកល្បងការងារបញ្ចប់ក្នុងរយៈពេល {n} ថ្ងៃ",
    birthdays: "ខួបកំណើតក្នុង 7 ថ្ងៃខាងមុខ",
    payroll: "បញ្ជីបើកប្រាក់ត្រូវអនុម័ត",
  },

  // ── The month so far ──────────────────────────────────────────────
  month: {
    title: "ខែនេះ",
    description: "{from} – {to} ធៀបនឹងថ្ងៃដូចគ្នាក្នុងខែមុន",
    attendanceRate: "អត្រាវត្តមាន",
    attendanceHint: "ថ្ងៃមកធ្វើការ ធៀបនឹងថ្ងៃដែលត្រូវមក",
    onTimeRate: "អត្រាមកទាន់ម៉ោង",
    onTimeHint: "ការមកដល់ក្នុងរយៈពេលអនុគ្រោះ",
    lateArrivals: "ការមកយឺត",
    lateMinutes: "យឺតសរុប {n} នាទី",
    leaveTaken: "ច្បាប់ដែលបានប្រើ",
    leaveHint: "ច្បាប់ដែលបានអនុម័ត គិតជាថ្ងៃ",
    vs: "ធៀបនឹង {date}",
    points: "{n} ពិន្ទុ",
    days: "{n} ថ្ងៃ",
    chartTitle: "វត្តមានប្រចាំថ្ងៃ",
    chartDescription: "ចំនួនបុគ្គលិកមកទាន់ម៉ោង មកយឺត និងអវត្តមាន ក្នុងមួយថ្ងៃៗ",
    chartEmpty: "ខែនេះមិនទាន់មានវត្តមានត្រូវបានកត់ត្រានៅឡើយទេ។",
    onTime: "ទាន់ម៉ោង",
    late: "មកយឺត",
    absent: "អវត្តមាន",
    topLateTitle: "មកយឺតញឹកញាប់ជាងគេ",
    topLateDescription: "ការមកយឺតក្នុងខែនេះ",
    topLateEmpty: "ខែនេះគ្មាននរណាម្នាក់មកយឺតទេ។",
    topLateDays: "{n} ដង",
    topLateMinutes: "សរុប {n} នាទី",
  },

  // ── The team ──────────────────────────────────────────────────────
  people: {
    title: "ក្រុមការងារ",
    description: "ចំនួនបុគ្គលិក និងការផ្លាស់ប្តូរក្នុងខែនេះ",
    active: "បុគ្គលិកសកម្ម",
    probation: "កំពុងសាកល្បងការងារ",
    joined: "ចូលថ្មី",
    left: "ចាកចេញ",
    thisMonth: "ខែនេះ",
    byBranch: "តាមសាខា",
    noBranch: "គ្មានសាខា",
    people: "បុគ្គលិក",
    open: "បើកបុគ្គលិក",
  },

  // ── Payroll ───────────────────────────────────────────────────────
  payroll: {
    title: "ប្រាក់បៀវត្សរ៍",
    description: "ខែបើកប្រាក់ចុងក្រោយ៖ {month}",
    none: "មិនទាន់មានបញ្ជីបើកប្រាក់នៅឡើយទេ។",
    net: "ប្រាក់ខែសុទ្ធ",
    employerCost: "ចំណាយសរុបរបស់ក្រុមហ៊ុន",
    paid: "ចំនួនបុគ្គលិកបានបើកប្រាក់",
    vs: "ធៀបនឹង {month}",
    runs: "បញ្ជីបើកប្រាក់",
    open: "បើកប្រាក់បៀវត្សរ៍",
  },

  // ── Recent check-ins ──────────────────────────────────────────────
  recent: {
    title: "ការស្កេនចូលថ្មីៗ",
    description: "សកម្មភាពវត្តមានចុងក្រោយ",
    viewAll: "មើលទាំងអស់",
    empty: "មិនទាន់មានវត្តមានត្រូវបានកត់ត្រានៅឡើយទេ។",
    late: "មកយឺត {n} នាទី",
  },
};
