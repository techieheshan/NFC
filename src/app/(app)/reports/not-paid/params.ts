import "server-only";

import { courseDisplayName } from "@/lib/course-name";
import { db } from "@/lib/db";
import { parseMonthParam } from "@/lib/report-half-no-charge";
import { buildNotPaid, currentColomboMonth } from "@/lib/report-not-paid";

/** The one reading of the address, used by the screen and the print page so they cannot differ. */
export async function loadNotPaid(params: Record<string, string | string[] | undefined>) {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  const toId = (v: string | string[] | undefined) => {
    const n = Number(first(v));
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  // A junk month means this month, never an error page.
  const { year, month } = parseMonthParam(first(params.month), currentColomboMonth());
  const courseId = toId(params.courseId);
  const teacherId = toId(params.teacherId);

  const [report, teachers, courses] = await Promise.all([
    buildNotPaid(year, month, { courseId, teacherId }),
    db.teacher.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.course.findMany({
      where: { active: true },
      select: {
        id: true, name: true, teacherId: true,
        grade: { select: { label: true } },
        subject: { select: { label: true } },
        classType: { select: { label: true } },
        teacher: { select: { name: true } },
      },
      orderBy: { id: "asc" },
    }),
  ]);

  const options = courses.map((c) => ({ id: c.id, teacherId: c.teacherId, title: courseDisplayName(c), sub: c.teacher.name }));
  const monthValue = `${year}-${String(month).padStart(2, "0")}`;
  const subtitle = [
    report.label,
    teacherId && `teacher = ${teachers.find((t) => t.id === teacherId)?.name}`,
    courseId && `course = ${options.find((c) => c.id === courseId)?.title}`,
    !teacherId && !courseId && "all courses",
  ].filter(Boolean).join(" · ");

  return { year, month, monthValue, courseId, teacherId, report, teachers, options, subtitle };
}
