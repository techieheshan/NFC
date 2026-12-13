import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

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
import { CoursePicker, MonthPicker, TeacherPicker } from "./pickers";

export const metadata = { title: "Student list report" };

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
  const [{ courses }, teachers, report] = await Promise.all([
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
        <MonthPicker year={year} month={month} label={report.label} courseId={courseId} teacherId={teacherId} show={show} />
        <MonthArrow href={after && monthHref(after)} label="Next month">
          <ChevronRight className="size-5" aria-hidden />
        </MonthArrow>
      </nav>

      <div className={isTeacher ? "" : "grid gap-2 sm:grid-cols-2"}>
        {/* A teacher never picks a teacher: theirs is fixed by their login. */}
        {!isTeacher && <TeacherPicker teachers={teachers} teacherId={teacherId} month={monthValue} show={show} />}
        <CoursePicker
          courses={courses.map((c) => ({ id: c.id, name: courseDisplayName(c), teacher: c.teacher.name }))}
          courseId={courseId}
          teacherId={teacherId}
          month={monthValue}
          show={show}
        />
      </div>

      {/* Keyed on the selection: a new selection remounts rather than syncing. */}
      <ReportScreen
        key={`${courseId ?? ""}|${teacherId ?? ""}|${monthValue}|${show}`}
        report={report}
        initialShow={show}
        monthValue={monthValue}
        courseId={courseId}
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
