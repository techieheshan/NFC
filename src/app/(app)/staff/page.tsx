import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { requireNavAccess } from "@/lib/authz";
import { db } from "@/lib/db";
import { staffPeople, type StaffPerson } from "@/lib/staff-people";

export const metadata = { title: "Staff people" };

/**
 * Staff people: who can sign the Daily Summary. Read-only and ADMIN only (the nav entry's roles), from accounts that already exist — no new
 * field. The signing rule is the Daily Summary's own (`splitSigners`), so this page cannot disagree with its pickers.
 */
export default async function StaffPage() {
  await requireNavAccess("/staff");

  const [logins, unlinked] = await Promise.all([
    db.user.findMany({
      where: { role: { in: ["ADMIN", "STAFF"] } },
      select: { id: true, username: true, role: true, active: true, staff: { select: { name: true, phone: true, active: true } } },
    }),
    db.staff.findMany({ where: { user: { is: null } }, select: { id: true, name: true, phone: true, active: true } }),
  ]);
  const people = staffPeople(logins, unlinked);
  const current = people.filter((p) => p.active);
  const gone = people.filter((p) => !p.active);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-semibold">Staff people</h1>
        <p className="text-muted-foreground text-xs">Who can sign the day.</p>
      </div>

      {current.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm">No staff people yet.</p>
      ) : (
        <People people={current} />
      )}

      {gone.length > 0 && (
        <details className="group rounded-xl border">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 text-sm [&::-webkit-details-marker]:hidden">
            <span className="flex-1 font-medium">Not active ({gone.length})</span>
            <ChevronDown className="text-muted-foreground size-4 shrink-0 group-open:[transform:rotate(180deg)]" aria-hidden />
          </summary>
          <div className="border-t">
            <People people={gone} bare />
          </div>
        </details>
      )}

      <Link href="/user-roles" className="text-primary flex min-h-11 items-center justify-center text-sm font-medium">
        Logins and passwords
      </Link>
    </div>
  );
}

/** One short line per person: who they are, and what they may sign, in words. */
function People({ people, bare }: { people: StaffPerson[]; bare?: boolean }) {
  return (
    <ul className={bare ? "divide-y" : "divide-y rounded-xl border"}>
      {people.map((p) => {
        const signs = p.canCheck ? "Prepare and check" : p.canPrepare ? "Prepare only" : "Cannot sign";
        return (
          <li key={p.key} className="flex min-h-14 items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{p.name}</span>
              <span className="text-muted-foreground block truncate text-xs">
                {p.login ? `${p.login.username === p.name ? "" : `${p.login.username} · `}${p.login.role === "ADMIN" ? "Admin" : "Staff"}` : "No login"}
                {p.login && !p.login.active && " · Login off"}
              </span>
            </span>
            <span className={`shrink-0 text-xs ${p.canPrepare ? "font-medium" : "text-muted-foreground"}`}>{signs}</span>
          </li>
        );
      })}
    </ul>
  );
}
