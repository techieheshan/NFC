import { db } from "@/lib/db";
import { classesForDate, colomboToday } from "@/lib/halls";
import { courseScopeFor } from "@/lib/reports";

/**
 * What a TEACHER's home screen shows: their own classes today, with the hall the one resolver gives (`classesForDate`, rule 25) and how
 * many students are enrolled. Read-only. Who they are comes from the database (`courseScopeFor`), never from the session, and a teacher
 * login with no Teacher attached sees nothing — the same fail-closed rule as the roster and the reports.
 */
export type TeacherToday = {
  date: string;
  /** The Teacher record's name; null when no Teacher is attached to the login. */
  name: string | null;
  attached: boolean;
  classes: { key: string; startTime: string; course: string; hall: string | null; students: number; extra: boolean }[];
};

export async function loadTeacherToday(user: { id: string; role: "ADMIN" | "STAFF" | "TEACHER" }): Promise<TeacherToday> {
  const { date } = colomboToday();
  const scope = await courseScopeFor(user);
  if (scope === null || !("teacherId" in scope)) return { date, name: null, attached: false, classes: [] };

  const [teacher, all] = await Promise.all([
    db.teacher.findUnique({ where: { id: scope.teacherId }, select: { name: true } }),
    classesForDate(date),
  ]);
  const mine = all.filter((c) => c.teacherId === scope.teacherId);

  const counts = mine.length
    ? await db.enrollment.groupBy({
        by: ["courseId"],
        where: { courseId: { in: [...new Set(mine.map((c) => c.courseId))] }, status: "ACTIVE" },
        _count: { _all: true },
      })
    : [];
  const byCourse = new Map(counts.map((r) => [r.courseId, r._count._all]));

  return {
    date,
    name: teacher?.name ?? null,
    attached: true,
    classes: mine.map((c) => ({
      key: c.key,
      startTime: c.startTime,
      course: c.course,
      hall: c.hall?.name ?? null,
      students: byCourse.get(c.courseId) ?? 0,
      extra: c.kind === "ADDITIONAL",
    })),
  };
}
