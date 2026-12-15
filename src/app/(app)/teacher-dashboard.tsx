import { BookOpenCheck, CalendarDays, FileText, Users } from "lucide-react";
import Link from "next/link";

import { navFor } from "@/config/nav";
import { loadTeacherToday } from "@/lib/teacher-today";
import { classLine, dateLine, greeting, startText } from "@/lib/teacher-today-view";

/**
 * The teacher's home (board "Dashboard, teacher"): hello, today's own classes, four big buttons.
 * Server-rendered, no client JS. The buttons come from the teacher's own menu (`navFor`), so a button only shows when the menu gives
 * the role that screen; this file never widens what a teacher can open.
 */
export async function TeacherDashboard({ user }: { user: { id: string; username: string; role: "ADMIN" | "STAFF" | "TEACHER" } }) {
  const today = await loadTeacherToday(user);
  const menu = new Map(navFor(user.role, "terminal").map((i) => [i.key, i.href]));

  const buttons = [
    { key: "daily-attendance", label: "Daily register", icon: BookOpenCheck, href: menu.get("daily-attendance"), primary: true },
    { key: "my-students", label: "My students", icon: Users, href: menu.get("my-students"), primary: false },
    { key: "payslips", label: "My payslip", icon: FileText, href: menu.get("payslips"), primary: false },
    // The class timetable report lets a teacher in and narrows it to their own classes (see reports/class-schedule).
    { key: "reports", label: "My timetable", icon: CalendarDays, href: menu.get("reports") ? `${menu.get("reports")}/class-schedule` : undefined, primary: false },
  ].filter((b): b is typeof b & { href: string } => b.href !== undefined);

  return (
    <div className="space-y-4.5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{greeting(today.name, user.username)}</h1>
        <p className="text-muted-foreground mt-0.5 text-sm">{dateLine(today.date)}</p>
      </div>

      <section aria-labelledby="today-h" className="bg-card border-border rounded-[18px] border px-3.5 py-1.5">
        <h2 id="today-h" className="py-2 text-sm font-semibold">Your classes today</h2>
        {!today.attached ? (
          <p className="text-muted-foreground border-t py-3 text-sm">No teacher profile is attached to this login yet. Ask the office.</p>
        ) : today.classes.length === 0 ? (
          <p className="text-muted-foreground border-t py-3 text-sm">No classes today.</p>
        ) : (
          <ul>
            {today.classes.map((c) => (
              <li key={c.key} className="flex items-center gap-3 border-t py-2.5">
                <span className="w-[74px] shrink-0 text-sm font-bold">{startText(c.startTime)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-snug font-semibold break-words">{c.course}</span>
                  <span className="text-muted-foreground block text-[13px]">
                    {classLine(c.hall, c.students)}
                    {c.extra ? " · Extra class" : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ul className="grid grid-cols-2 gap-2.5">
        {buttons.map((b) => (
          <li key={b.key}>
            <Link
              href={b.href}
              className={`focus-visible:ring-ring flex h-[104px] flex-col justify-between rounded-[18px] p-3.5 focus-visible:ring-2 focus-visible:outline-none ${
                b.primary ? "bg-[#8133d6] text-white" : "border-border bg-card border text-[#16111f]"
              }`}
            >
              <b.icon className={`size-7 ${b.primary ? "text-white" : "text-[#8133d6]"}`} aria-hidden />
              <span className="text-base font-semibold">{b.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
