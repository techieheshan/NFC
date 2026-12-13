import { Check, Minus } from "lucide-react";

import { requireNavAccess } from "@/lib/authz";
import { db } from "@/lib/db";
import { staffPeople } from "@/lib/staff-people";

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

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Staff people</h1>
        <p className="hidden sm:block text-muted-foreground mt-1 text-sm">
          Who can sign the day. Logins and passwords are on User Roles; this list only shows what each person may sign.
        </p>
      </div>

      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.key} className={`rounded-2xl border bg-white p-3 ${p.active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold">{p.name}</p>
                <p className="text-muted-foreground text-sm">
                  {p.login ? `${p.login.username === p.name ? "" : `${p.login.username} · `}${p.login.role === "ADMIN" ? "Admin" : "Staff"}` : "No login"}
                  {!p.active && " · Not active"}
                  {p.login && !p.login.active && " · Login off"}
                </p>
              </div>
            </div>
            <ul className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <Can ok={p.canPrepare} label="Can prepare the day" />
              <Can ok={p.canCheck} label="Can check the day" />
            </ul>
          </li>
        ))}
        {people.length === 0 && <li className="text-muted-foreground rounded-2xl border p-4 text-sm">No staff people yet.</li>}
      </ul>
    </div>
  );
}

function Can({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={`flex min-h-11 items-center gap-2 rounded-xl px-3 ${ok ? "bg-[#e6f6ec] text-[#14653a]" : "bg-[#f4f4f6] text-[#6b6b76]"}`}>
      {ok ? <Check className="size-4" aria-hidden /> : <Minus className="size-4" aria-hidden />}
      <span>{ok ? label : `Cannot ${label.replace(/^Can /, "")}`}</span>
    </li>
  );
}
