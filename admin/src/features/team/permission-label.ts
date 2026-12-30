import type { TKey } from "@/lib/i18n";

/** "plans.manage" as "Plans: manage", from the team texts. */
export function permissionLabel(t: (key: TKey) => string, code: string): string {
  const [area, level] = code.split(".");
  return `${t(`team.${area}` as TKey)}: ${t(`team.${level}` as TKey)}`;
}
