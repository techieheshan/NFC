import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { navFor } from "@/config/nav";
import { BIG_TILE_KEYS, GROUP_CLASS, groupOf, isAdminOnly } from "@/lib/dashboard-tiles";

import { TeacherDashboard } from "./teacher-dashboard";

/**
 * Main Dashboard — the tile grid.
 *
 * On the terminal this IS the whole menu (there is no sidebar under `lg`); on
 * desktop it doubles as quick-launch next to the sidebar. Tiles are big, plain
 * links: no client JS, tap targets sized for a phone held one-handed.
 *
 * Attendance and Payment are the two big tiles; everything else is a colour-coded
 * tile (Students / Money / Classes, orange "Admin" badge on admin-only ones).
 * The tiles still come from `navFor` — this page only decides how they look.
 * No transform / scale animation here (Chrome 102 and a light screen).
 */
export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  // A teacher gets their own home (hello, today's classes, four buttons); ADMIN and STAFF keep the tile grid.
  if (session.user.role === "TEACHER") return <TeacherDashboard user={session.user} />;

  const tiles = navFor(session.user.role, "terminal");
  const big = tiles.filter((t) => (BIG_TILE_KEYS as readonly string[]).includes(t.key));
  const rest = tiles.filter((t) => !(BIG_TILE_KEYS as readonly string[]).includes(t.key));
  const showBadge = session.user.role === "ADMIN";

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Dashboard</h1>

      {tiles.length === 0 ? (
        <p className="text-muted-foreground text-sm">No modules are assigned to your role yet.</p>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {big.map((item, i) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className={`focus-visible:ring-ring flex h-[132px] flex-col items-center justify-center gap-3 rounded-[20px] text-white focus-visible:ring-2 focus-visible:outline-none ${
                    i === 0 ? "bg-[#8133d6]" : "bg-[#4a237a]"
                  }`}
                >
                  <span className={`grid size-14 place-items-center rounded-full ${i === 0 ? "bg-[#9654e0]" : "bg-[#5e3392]"}`}>
                    <item.icon className="size-7" aria-hidden />
                  </span>
                  <span className="text-base font-semibold">{item.label}</span>
                </Link>
              </li>
            ))}
            {rest.map((item) => {
              const adminOnly = isAdminOnly(item.roles);
              const c = GROUP_CLASS[adminOnly ? "admin" : groupOf(item.key)];
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="border-border bg-card focus-visible:ring-ring relative flex h-28 flex-col items-center justify-center gap-2.5 rounded-[18px] border text-center focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span className={`grid size-12 place-items-center rounded-full ${c.disc}`}>
                      <item.icon className={`size-6 ${c.icon}`} aria-hidden />
                    </span>
                    <span className="px-1.5 text-sm leading-tight font-semibold">{item.label}</span>
                    {adminOnly && showBadge && (
                      <span className="absolute top-2 right-2 rounded-full bg-[#FFF1E0] px-2 py-0.5 text-[11px] font-bold text-[#9A4A00]">Admin</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          {showBadge && (
            <ul className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 px-1 text-xs">
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border border-[#8133d6] bg-[#f1eaff]" aria-hidden />Students</li>
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border border-[#1F7A4A] bg-[#E3F4EA]" aria-hidden />Money</li>
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border border-[#1E4E9A] bg-[#E3EEFB]" aria-hidden />Classes</li>
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border border-[#9A4A00] bg-[#FFF1E0]" aria-hidden />Admin only</li>
            </ul>
          )}
        </>
      )}
    </div>
  );
}
