import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { courseDisplayName } from "@/lib/course-name";
import { db } from "@/lib/db";
import {
  buildStudentList,
  currentColomboMonth,
  reportableCourses,
} from "@/lib/report-student-list";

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
      <div>
        <BackToReports />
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

      {/* Folded so the figures come first. Keyed on the selection, so it closes again once a new one is shown. */}
      <details key={`${courseId ?? ""}|${teacherId ?? ""}|${monthValue}`} className="bg-muted rounded-2xl border">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-5 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{isTeacher ? "Change month or course" : "Change month, teacher or course"}</span>
            <span className="text-muted-foreground block text-xs">
              {report.label} · {(isTeacher ? ownName : teachers.find((t) => t.id === teacherId)?.name) ?? "All teachers"}
            </span>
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
      <ReportScreen key={`${courseId ?? ""}|${teacherId ?? ""}|${monthValue}`} report={report} />
    </div>
  );
}
