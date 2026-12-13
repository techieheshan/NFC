import Link from "next/link";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { courseDisplayName } from "@/lib/course-name";
import { db } from "@/lib/db";
import { parseMonthParam } from "@/lib/report-half-no-charge";
import {
  buildStudentList,
  currentColomboMonth,
  reportableCourses,
} from "@/lib/report-student-list";
import { courseTitle, monthKey, parseShow, stepMonth, studentListHref } from "@/lib/student-list-view";

import { BackToReports } from "../back-to-reports";
import { ReportScreen } from "../report-screen";

export const metadata = { title: "Student list report" };

const FIELD = "border-input bg-background h-11 w-full min-w-0 rounded-md border px-3 py-1 text-base shadow-xs";

function toStr(v: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw !== "" ? raw : undefined;
}
function toId(v: string | string[] | undefined): number | undefined {
  const n = Number(toStr(v));
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

export default async function StudentListPage({ searchParams }: PageProps<"/reports/student-list">) {
  // All three roles. What a TEACHER may see is narrowed in the library, from
  // the database — not from anything in this request.
  const user = await requireNavAccess("/reports");
  const isTeacher = user.role === "TEACHER";

  const params = await searchParams;
  const teacherId = toId(params.teacherId);
  const courseId = toId(params.courseId);

  // A real month from 2000 to 2100, else this month: the arrows below do arithmetic on it.
  const { year, month } = parseMonthParam(toStr(params.month), currentColomboMonth());
  const show = parseShow(toStr(params.show));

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

  const monthValue = monthKey(year, month);
  const teacherByCourse = Object.fromEntries(courses.map((c) => [c.id, c.teacher.name]));
  // Set only when one course was asked for AND this login may see it.
  const course = report.course;
  const before = stepMonth(year, month, -1);
  const after = stepMonth(year, month, 1);
  const monthHref = (m: { year: number; month: number }) =>
    studentListHref({ month: monthKey(m.year, m.month), courseId, teacherId, show });

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div>
        {courseId ? (
          <Button asChild variant="ghost" className="-ml-3 h-11 px-3">
            <Link href={studentListHref({ month: monthValue, teacherId, show })}>&larr; All courses</Link>
          </Button>
        ) : (
          <BackToReports />
        )}
        <h1 className="text-2xl font-semibold tracking-tight break-words">
          {course ? courseTitle(course.name, course.teacher) : "Student list"}
        </h1>
        {course && <p className="text-muted-foreground text-sm">{course.teacher}</p>}
      </div>

      <nav aria-label="Month" className="flex items-center gap-2">
        <MonthArrow href={before && monthHref(before)} label="Previous month">
          <ChevronLeft className="size-5" aria-hidden />
        </MonthArrow>
        <p className="min-w-0 flex-1 text-center">
          <span className="block text-lg leading-tight font-bold">{report.label}</span>
          <span className="text-muted-foreground block text-xs">Billing month</span>
        </p>
        <MonthArrow href={after && monthHref(after)} label="Next month">
          <ChevronRight className="size-5" aria-hidden />
        </MonthArrow>
      </nav>

      {blocked && (
        <p className="border-destructive bg-destructive-soft text-destructive rounded-lg border px-4 py-3 text-sm">
          This login is not linked to a teacher record, so it has no courses.
        </p>
      )}

      {/* Folded so the figures come first. Keyed on the selection, so it closes again once a new one is shown. */}
      <details key={`${courseId ?? ""}|${teacherId ?? ""}|${monthValue}`} className="bg-muted rounded-2xl border">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-3 py-1 [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-5 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{isTeacher ? "Jump to a course or month" : "Pick a teacher, course or month"}</span>
            {teacherId && !isTeacher && (
              <span className="text-muted-foreground block text-xs">{teachers.find((t) => t.id === teacherId)?.name}</span>
            )}
          </span>
        </summary>
        <form className="grid grid-cols-2 items-end gap-3 border-t p-3">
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
          <Button asChild variant="outline" className="h-11 bg-white"><Link href="/reports/student-list">Clear</Link></Button>
        </form>
      </details>

      {/* Keyed on the selection: a new selection remounts rather than syncing. */}
      <ReportScreen
        key={`${courseId ?? ""}|${teacherId ?? ""}|${monthValue}|${show}`}
        report={report}
        initialShow={show}
        monthValue={monthValue}
        teacherId={teacherId}
        teacherByCourse={teacherByCourse}
      />
    </div>
  );
}

/** A 44 px step to the month before or after; greyed where there is none. */
function MonthArrow({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  const box = "grid size-11 shrink-0 place-items-center rounded-xl border bg-white";
  return href ? (
    <Link href={href} aria-label={label} className={`${box} focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none`}>
      {children}
    </Link>
  ) : (
    <span className={`${box} opacity-40`} aria-hidden>
      {children}
    </span>
  );
}
