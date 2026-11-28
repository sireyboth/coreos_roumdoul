import type { Dictionary } from "../../en";

// Corrections tab (components/dashboard/attendance/attendance-corrections.tsx) — same keys as en/attendance/corrections.ts.

export const corrections: Dictionary["attendance"]["corrections"] = {
  // ── Toolbar ──────────────────────────────────────────────────────
  request: "ស្នើសុំកែតម្រូវ",

  // ── New request form ─────────────────────────────────────────────
  formTitle: "ស្នើសុំកែតម្រូវវត្តមាន",
  formDescription: "សំណើនេះត្រូវការការអនុម័តពីប្រធានរបស់លោកអ្នក។",
  missedScans: "ការស្កេនដែលបានខកខាន",
  missedScansHint: "សូមបញ្ចូលតែការស្កេនដែលភ្លេចប៉ុណ្ណោះ ហើយជ្រើសរើសថាជាការស្កេនចូល ឬស្កេនចេញ ឧ. បញ្ចូលតែ 12:00 ស្កេនចេញ ប្រសិនបើមិនបានស្កេនចេញពេលសម្រាកអាហារថ្ងៃត្រង់។",
  scanN: "ការស្កេនទី {n}",
  checkIn: "ស្កេនចូល",
  checkOut: "ស្កេនចេញ",
  typeMissing: "សូមជ្រើសរើស ស្កេនចូល ឬ ស្កេនចេញ សម្រាប់ម៉ោងនីមួយៗ។",
  removeTime: "លុបម៉ោងនេះ",
  addTime: "បន្ថែមម៉ោងផ្សេងទៀត",
  submitting: "កំពុងដាក់ស្នើ…",
  submit: "ដាក់ស្នើសំណើ",
  requested: "បានដាក់ស្នើការកែតម្រូវ",
  requestedHint: "ប្រធានរបស់លោកអ្នកនឹងពិនិត្យសំណើនេះ។",

  // ── Table ────────────────────────────────────────────────────────
  colMissedDay: "ថ្ងៃខកខាន",
  colRequestedOn: "ថ្ងៃស្នើសុំ",
  colScans: "ការស្កេនត្រូវបន្ថែម",
  sortEarliest: "ពីម៉ោងដំបូងទៅចុងក្រោយ",
  sortLatest: "ពីម៉ោងចុងក្រោយទៅដំបូង",
  reviewedBy: "ដោយ {name}",
  searchManager: "ស្វែងរកតាមបុគ្គលិក ឬមូលហេតុ…",
  searchOwn: "ស្វែងរកតាមមូលហេតុ…",
  empty: "មិនមានសំណើកែតម្រូវវត្តមានទេ",
  emptyHint: "មិនមានអ្វីត្រូវពិនិត្យនៅពេលនេះទេ។",
  review: "ពិនិត្យ",
  open: "បើក",

  // ── Review dialog ────────────────────────────────────────────────
  activity: "សកម្មភាព",
  requestedBy: "បានស្នើសុំដោយ {name}",
  waiting: "កំពុងរង់ចាំប្រធានពិនិត្យ",
  title: "ការកែតម្រូវវត្តមាន",
  decidedBy: "{status} ដោយ {name}",
  remark: "កំណត់សម្គាល់ជូនបុគ្គលិក",
  reasonOptional: "មូលហេតុ (ស្រេចចិត្ត)",
  remarkPlaceholder: "ស្រេចចិត្តពេលអនុម័ត តែចាំបាច់ពេលបដិសេធ",
  remarkMissing: "សូមបញ្ចូលកំណត់សម្គាល់។ បុគ្គលិកនឹងឃើញកំណត់សម្គាល់នេះ។",
  dayPreview: "ថ្ងៃនេះ ពេលបន្ថែមការស្កេនទាំងនេះ",
  dayPreviewSchedule: "កាលវិភាគ៖ {slots}",
  dayPreviewNoSchedule: "ថ្ងៃនេះគ្មានកាលវិភាគ — ការស្កេនត្រូវផ្គូផ្គងតាមលំដាប់ (ចូល ចេញ ចូល…)។",
  onRecord: "មានរួចហើយ",
  newScan: "ថ្មី",
  countsAs: "រាប់ជា {type}",
  countsAsNothing: "មិនត្រូវបានរាប់",
  mismatch: "បុគ្គលិកថាជា {said} ប៉ុន្តែកាលវិភាគរាប់ជា {actual}។",
  noMatch: "ម៉ោង {time} នៅឆ្ងាយពេកពីម៉ោងទាំងអស់ក្នុងកាលវិភាគ ដូច្នេះវាមិនត្រូវបានរាប់ទេ។",
  checkFirst: "សូមពិនិត្យមុនពេលអនុម័ត",
  cancelRequest: "លុបចោលសំណើ",
  approved: "បានអនុម័តការកែតម្រូវ",
  approvedHint: "ការស្កេនត្រូវបានបន្ថែម ហើយថ្ងៃនេះត្រូវបានគណនាឡើងវិញ។",
  rejected: "បានបដិសេធការកែតម្រូវ",
  cancelled: "បានលុបចោលការកែតម្រូវ",
};
