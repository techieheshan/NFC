import type { UserRole } from "@prisma/client";

import { navFor } from "@/config/nav";

/**
 * The Setup hub (board "Setup hub"): one page that links to the Setup screens that already exist.
 *
 * It decides nothing about access. A row is shown only when its href is in `navFor(role, "desktop")`, so the hub can never
 * list a screen the role's menu does not already offer, and every target page still guards itself (rule 29). Presentation only.
 */
export type SetupRow = { key: string; title: string; blurb: string; href: string; iconKey: string; adminOnly: boolean };

/** `onlyAdmin`: a view inside a screen others may open, which only an ADMIN is offered. */
const ROWS: (Omit<SetupRow, "adminOnly"> & { onlyAdmin?: true })[] = [
  { key: "subjects", title: "Subjects", blurb: "The subjects students study", href: "/admin/subjects", iconKey: "subjects" },
  { key: "streams", title: "Streams & subjects", blurb: "Which subjects each stream has", href: "/admin/streams", iconKey: "streams" },
  { key: "grades", title: "Grades", blurb: "Grade 6 to A/L", href: "/admin/grades", iconKey: "grades" },
  { key: "teachers", title: "Teachers", blurb: "Logins are made together with the teacher", href: "/admin/teachers", iconKey: "teachers" },
  { key: "courses", title: "Courses and fees", blurb: "The unit students enrol into · fee and share %", href: "/admin/courses", iconKey: "courses" },
  { key: "combos", title: "Combo prices", blurb: "Discounted bundles of courses", href: "/admin/combos", iconKey: "combos" },
  { key: "halls", title: "Halls", blurb: "Rooms and their icons · today's moves live on Hall Allocation", href: "/admin/halls", iconKey: "halls" },
  { key: "price-list", title: "Price list", blurb: "Extra-payment items", href: "/extra-payments/items", iconKey: "price-list" },
  { key: "income-categories", title: "Income categories", blurb: "The kinds of other income", href: "/other-incomes/categories", iconKey: "income-categories" },
  { key: "staff", title: "Staff people", blurb: "Who can sign the day", href: "/staff", iconKey: "staff" },
  { key: "staff-advances", title: "Staff advances", blurb: "Money advanced to staff, per person", href: "/expenses?tab=staff", iconKey: "staff-advances", onlyAdmin: true },
];

/** The nav item that guards a row's page ("/extra-payments/items" is guarded by "/extra-payments"). */
const GUARD: Record<string, string> = {
  "/extra-payments/items": "/extra-payments",
  "/other-incomes/categories": "/other-incomes",
  "/expenses?tab=staff": "/expenses",
};

export function setupRowsFor(role: UserRole, teacherCount: number | null): SetupRow[] {
  const items = navFor(role, "desktop");
  const rows: SetupRow[] = [];
  for (const { onlyAdmin, ...r } of ROWS) {
    const item = items.find((i) => i.href === (GUARD[r.href] ?? r.href));
    if (!item || (onlyAdmin && role !== "ADMIN")) continue;
    const blurb = r.key === "teachers" && teacherCount !== null ? `${teacherCount} active · ${r.blurb.charAt(0).toLowerCase()}${r.blurb.slice(1)}` : r.blurb;
    rows.push({ ...r, blurb, adminOnly: onlyAdmin === true || !item.roles.includes("STAFF") });
  }
  return rows;
}
