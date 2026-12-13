import Link from "next/link";
import { CalendarDays, CircleAlert, Clock, Percent, ReceiptText, Users, Wallet, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { courseDisplayName } from "@/lib/course-name";
import { DAY_COLORS } from "@/lib/day-colors";
import { db } from "@/lib/db";
import {
  buildStudentList,
  currentColomboMonth,
  reportableCourses,
} from "@/lib/report-student-list";

import { ReportScreen } from "./report-screen";

export const metadata = { title: "Reports" };

const FIELD = "border-input bg-background h-11 w-full min-w-0 rounded-md border px-3 py-1 text-base shadow-xs";

function toStr(v: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw !== "" ? raw : undefined;
}
function toId(v: string | string[] | undefined): number | undefined {
  const n = Number(toStr(v));
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

const TILE =
  "focus-visible:ring-ring flex h-auto min-h-14 items-center justify-start gap-2 rounded-2xl border-2 px-3 text-sm leading-tight font-semibold whitespace-normal focus-visible:ring-2 focus-visible:outline-none";

/** Borrows a weekday's swatch: a set of clearly different, non-status colours. */
function tileColors(day: keyof typeof DAY_COLORS, current?: boolean) {
  const col = DAY_COLORS[day];
  return current
    ? { backgroundColor: col.solid, borderColor: col.solid, color: "#ffffff" }
    : { backgroundColor: col.tint, borderColor: col.edge, color: col.ink };
}

/** One big coloured way into a report; the one on screen is filled. */
function ReportTile({
  href,
  day,
  icon: Icon,
  current,
  children,
}: {
  href: string;
  day: keyof typeof DAY_COLORS;
  icon: LucideIcon;
  current?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={TILE}
      style={tileColors(day, current)}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </Link>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  // All three roles. What a TEACHER may see is narrowed in the library, from
  // the database — not from anything in this request.
  const user = await requireNavAccess("/reports");
  const isTeacher = user.role === "TEACHER";

  const params = await searchParams;
  const teacherId = toId(params.teacherId);
  const courseId = toId(params.courseId);

  const asked = toStr(params.month);
  const now = currentColomboMonth();
  const [year, month] =
    asked && /^\d{4}-\d{2}$/.test(asked) ? asked.split("-").map(Number) : [now.year, now.month];

  // Independent reads, so they run side by side. On a remote database every
  // query is a few hundred milliseconds of round trip; asked one after another
  // they made this the slowest screen in the app (~2.5s a tap).
  const [{ courses, blocked, teacherScoped }, teachers, report] = await Promise.all([
    reportableCourses(user, teacherId),
    // Teachers never pick a teacher — theirs is fixed and shown read-only.
    isTeacher
      ? Promise.resolve([] as { id: number; name: string }[])
      : db.teacher.findMany({
          where: { active: true },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
    // "All courses" is a real selection now, so the report is always built —
    // there is no "pick a course first" state to fall back to.
    buildStudentList(user, { courseId, teacherId, year, month }),
  ]);
  const ownName = isTeacher && teacherScoped
    ? (await db.teacher.findUnique({ where: { id: teacherScoped }, select: { name: true } }))?.name ?? null
    : null;

  const monthValue = `${year}-${String(month).padStart(2, "0")}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* The other reports live under /reports/*; this is the way in. */}
      <nav aria-label="Reports" className="grid grid-cols-2 gap-2">
        <ReportTile href="/reports" day="MON" icon={Users} current>Student list</ReportTile>
        <ReportTile href="/reports/class-schedule" day="TUE" icon={CalendarDays}>Class schedule</ReportTile>
        <ReportTile href="/reports/timetable" day="WED" icon={Clock}>Timetable</ReportTile>
        {!isTeacher && (
          <>
            <ReportTile href="/reports/not-paid" day="SAT" icon={CircleAlert}>Not paid</ReportTile>
            <ReportTile href="/reports/monthly-income" day="FRI" icon={Wallet}>Month-end</ReportTile>
          </>
        )}
        {/* The review of what staff recorded as Half or No charge: the admin's, so only the admin sees the way in. */}
        {user.role === "ADMIN" && (
          <Button asChild variant="outline" className={TILE} style={tileColors("THU")}>
            <Link href="/reports/half-no-charge">
              <Percent className="size-5 shrink-0" aria-hidden />
              Half &amp; No charge
            </Link>
          </Button>
        )}
        {/* Every payment day by day, with receipt numbers: money detail, so the admin's alone, like the button above. */}
        {user.role === "ADMIN" && (
          <Button asChild variant="outline" className={TILE} style={tileColors("SUN")}>
            <Link href="/reports/payment-details">
              <ReceiptText className="size-5 shrink-0" aria-hidden />
              Payment details
            </Link>
          </Button>
        )}
      </nav>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Student list report</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Who has paid for a course in a given month. Read-only, by billing month —
          a fee stamped for that month counts however late it was taken.
        </p>
      </div>

      {blocked && (
        <p className="border-destructive bg-destructive-soft text-destructive rounded-lg border px-4 py-3 text-sm">
          This login is not linked to a teacher record, so it has no courses.
        </p>
      )}

      <form className="bg-muted grid grid-cols-2 items-end gap-3 rounded-xl border p-3">
        <div className="col-span-2 space-y-2">
          <label htmlFor="teacherId" className="block text-sm font-medium">Teacher</label>
          {isTeacher ? (
            // Fixed, and not a form field at all — there is nothing to submit.
            <p className={`${FIELD} flex items-center bg-muted`}>{ownName ?? "—"}</p>
          ) : (
            <select id="teacherId" name="teacherId" className={FIELD} defaultValue={teacherId ?? ""}>
              <option value="">All teachers</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
        </div>

        <div className="col-span-2 space-y-2">
          <label htmlFor="courseId" className="block text-sm font-medium">Course</label>
          <select id="courseId" name="courseId" className={`${FIELD} w-full`} defaultValue={courseId ?? ""}>
            {/* A teacher's "all" is all of THEIR courses: the option submits an
                empty courseId and the scope in the library does the narrowing. */}
            <option value="">All courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{courseDisplayName(c)}</option>
            ))}
          </select>
        </div>

        <div className="col-span-2 space-y-2">
          <label htmlFor="month" className="block text-sm font-medium">Month</label>
          <input id="month" name="month" type="month" className={FIELD} defaultValue={monthValue} />
        </div>

        <Button type="submit" className="h-11">Show</Button>
        <Button asChild variant="outline" className="h-11 bg-white"><Link href="/reports">Clear</Link></Button>
      </form>

      {/* Keyed on the selection: a new selection remounts rather than syncing. */}
      <ReportScreen key={`${courseId ?? ""}|${teacherId ?? ""}|${monthValue}`} report={report} />
    </div>
  );
}
