import type { UserRole } from "@prisma/client";

import { navFor, type NavItem } from "@/config/nav";

/**
 * How the phone's burger menu GROUPS the menu (board "Burger menu"): COUNTER / THE DAY / MONEY / PEOPLE & SETUP.
 *
 * Presentation only. The items — and so who may see each one — are exactly `navFor(role, "desktop")` from `nav.ts`, the same list the
 * sidebar renders; this file only buckets them under headings. It cannot add an item or show one to a role `nav.ts` did not give it, and
 * `menu-groups.test.ts` checks that for every role against the old (ungrouped) sections. A key this file does not know goes to the last
 * group, so a new menu item is never lost. The desktop sidebar is untouched and still uses `navSectionsFor`.
 */
export type MenuGroupKey = "counter" | "day" | "money" | "people";

const GROUPS: { key: MenuGroupKey; heading: string; keys: readonly string[] }[] = [
  { key: "counter", heading: "Counter", keys: ["attendance", "payment", "registration", "search"] },
  { key: "day", heading: "The day", keys: ["daily-attendance", "daily-summary", "schedules", "hall-allocation"] },
  { key: "money", heading: "Money", keys: ["expenses", "other-incomes", "extra-payments", "receipts", "payslips", "salary-adjustments", "reports"] },
  // the last group also takes anything unknown
  { key: "people", heading: "People & setup", keys: [] },
];

export type MenuSection = { key: string; heading: string | null; items: NavItem[] };

export function menuSectionsFor(role: UserRole): MenuSection[] {
  const items = navFor(role, "desktop");
  const home = items.filter((i) => i.key === "dashboard");
  const rest = items.filter((i) => i.key !== "dashboard");

  const claimed = new Set(GROUPS.flatMap((g) => g.keys));
  const sections: MenuSection[] = [];
  if (home.length) sections.push({ key: "home", heading: null, items: home });

  for (const g of GROUPS) {
    const mine = g.key === "people" ? rest.filter((i) => !claimed.has(i.key)) : rest.filter((i) => g.keys.includes(i.key));
    // keep the order the menu config gives them, not the order listed above
    if (mine.length) sections.push({ key: g.key, heading: g.heading, items: mine });
  }
  return sections;
}
