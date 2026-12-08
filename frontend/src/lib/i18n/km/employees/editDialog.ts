// Edit-employee modal (components/dashboard/employees/employee-edit-dialog.tsx)
// and the read-only profile sections that open it.

export const editDialog = {
  // ── Profile sections ─────────────────────────────────────────────
  editProfile: "កែប្រែប្រវត្តិរូប",
  notSet: "មិនទាន់កំណត់",
  openProfile: "បើកប្រវត្តិរូបពេញ",

  // ── Quick view drawer (employee-quick-view.tsx) ──────────────────
  call: "ហៅទូរស័ព្ទ",
  sendEmail: "អ៊ីមែល",
  tab: { overview: "ទិដ្ឋភាពទូទៅ", job: "ការងារ", personal: "ផ្ទាល់ខ្លួន", pay: "ប្រាក់ខែ" },
  stat: { code: "លេខសម្គាល់បុគ្គលិក", tenure: "រយៈពេលធ្វើការ", salary: "ប្រាក់ខែគោល", complete: "ប្រវត្តិរូប" },
  // Time with the company: "2y 3m", "5m", "New".
  tenureYm: "{y}ឆ្នាំ {m}ខែ",
  tenureY: "{y}ឆ្នាំ",
  tenureM: "{m}ខែ",
  tenureNew: "ថ្មី",
  stillMissing: "នៅខ្វះព័ត៌មាន",
  stillMissingHint: "ចុចលើផ្នែកណាមួយ ដើម្បីបំពេញព័ត៌មានដែលខ្វះ។",

  // ── Closing with unsaved changes ─────────────────────────────────
  discardTitle: "បោះបង់ការកែប្រែ?",
  discardHint: "អ្វីដែលអ្នកបានវាយបញ្ចូលក្នុងផ្ទាំងនេះ មិនទាន់បានរក្សាទុកនៅឡើយទេ។",
  discard: "បោះបង់",
};
