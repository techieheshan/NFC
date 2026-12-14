import Link from "next/link";
import {
  Banknote,
  BookOpen,
  ChevronRight,
  DoorOpen,
  GraduationCap,
  HandCoins,
  Layers,
  School,
  Scale,
  ShoppingBag,
  UsersRound,
  Users,
  type LucideIcon,
} from "lucide-react";

import { requireNavAccess } from "@/lib/authz";
import { db } from "@/lib/db";
import { setupRowsFor } from "@/lib/setup-hub";

export const metadata = { title: "Setup" };

const ICONS: Record<string, LucideIcon> = {
  subjects: BookOpen,
  streams: Layers,
  grades: GraduationCap,
  teachers: Users,
  courses: School,
  combos: Scale,
  halls: DoorOpen,
  "price-list": ShoppingBag,
  "income-categories": Banknote,
  staff: UsersRound,
  "staff-advances": HandCoins,
};

/**
 * Setup hub: one page of links to the Setup screens that already exist. It shows a row only when the role's menu already offers that
 * screen (`setupRowsFor`), and every screen guards itself. The one number on it — active teachers — is a plain count.
 */
export default async function SetupPage() {
  const user = await requireNavAccess("/setup");
  const teacherCount = await db.teacher.count({ where: { active: true } });
  const rows = setupRowsFor(user.role, teacherCount);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Setup</h1>
        <p className="hidden sm:block text-muted-foreground mt-1 text-sm">Things set once and touched rarely.</p>
      </div>

      <ul className="space-y-2">
        {rows.map((r) => {
          const Icon = ICONS[r.iconKey] ?? Layers;
          return (
            <li key={r.key}>
              <Link
                href={r.href}
                className="focus-visible:ring-ring flex min-h-14 items-center gap-3 rounded-2xl border bg-white p-3 focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f1e8fb] text-[#6b2fb3]">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-base font-semibold">
                    {r.title}
                    {r.adminOnly && <span className="rounded-full bg-[#fff1e0] px-2 py-0.5 text-xs font-medium text-[#b45309]">Admin</span>}
                  </span>
                  <span className="text-muted-foreground block text-sm">{r.blurb}</span>
                </span>
                <ChevronRight className="text-muted-foreground size-5 shrink-0" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
