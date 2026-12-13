import type { UserRole } from "@prisma/client";

/**
 * Presentation of the dashboard tiles (board "Dashboard, admin and staff"). The TILES themselves still come from `navFor` in
 * `src/config/nav.ts` (one menu, rule 7): this file only decides how a tile LOOKS. It never decides who sees what.
 *
 * Colours are grouped by what the screen is for — Students, Money, Classes — and a tile that only an administrator may open
 * (derived from the item's own `roles`, not listed here) gets the orange "Admin" badge. The group is a colour hint on top of the
 * label and icon, never the only cue. A key this file does not know falls back to the Students look, so a new menu item still renders.
 */
export type TileGroup = "students" | "money" | "classes";

const GROUP_BY_KEY: Record<string, TileGroup> = {
  registration: "students",
  search: "students",
  "my-students": "students",
  students: "students",
  "daily-summary": "money",
  expenses: "money",
  receipts: "money",
  "other-incomes": "money",
  "extra-payments": "money",
  payslips: "money",
  "salary-adjustments": "money",
  payment: "money",
  "daily-attendance": "classes",
  schedules: "classes",
  reports: "classes",
  "hall-allocation": "classes",
};

/** Full class strings (Tailwind only sees whole literals). `ring` is the icon disc, `text` the icon colour. */
export const GROUP_CLASS: Record<TileGroup | "admin", { disc: string; icon: string }> = {
  students: { disc: "bg-[#f1eaff]", icon: "text-[#8133d6]" },
  money: { disc: "bg-[#E3F4EA]", icon: "text-[#1F7A4A]" },
  classes: { disc: "bg-[#E3EEFB]", icon: "text-[#1E4E9A]" },
  admin: { disc: "bg-[#FFF1E0]", icon: "text-[#9A4A00]" },
};

export function groupOf(key: string): TileGroup {
  return GROUP_BY_KEY[key] ?? "students";
}

/** True when ADMIN is the only role that may open the item (read from the item, so it cannot drift from nav.ts). */
export function isAdminOnly(roles: readonly UserRole[]): boolean {
  return roles.length > 0 && roles.every((r) => r === "ADMIN");
}

/** The two big tiles at the top: the counter's two jobs. Keys only; the nav config still decides whether the viewer has them. */
export const BIG_TILE_KEYS = ["attendance", "payment"] as const;
