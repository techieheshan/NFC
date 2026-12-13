import "server-only";

import type { UserRole } from "@prisma/client";

import { db } from "@/lib/db";
import { buildClassSchedule } from "@/lib/report-class-schedule";
import { DAYS, DAY_LABEL } from "@/lib/schedule-time";

/** The one reading of the address, used by the screen and the print page so they cannot differ. */
export async function loadClassSchedule(user: { id: string; role: UserRole }, params: Record<string, string | string[] | undefined>) {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  const isTeacher = user.role === "TEACHER";
  const n = Number(first(params.teacherId));
  const teacherId = !isTeacher && Number.isInteger(n) && n > 0 ? n : undefined;
  const asked = first(params.day);
  const day = DAYS.find((d) => d === asked);

  const report = await buildClassSchedule(user, { teacherId, day });
  const teachers = isTeacher ? [] : await db.teacher.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const ownName =
    isTeacher && report.scopedToTeacher
      ? (await db.teacher.findUnique({ where: { id: report.scopedToTeacher }, select: { name: true } }))?.name ?? null
      : null;

  const subtitle = [
    isTeacher ? `${ownName ?? "Your"} classes` : "All classes",
    teacherId && teachers.find((t) => t.id === teacherId)?.name,
    day && DAY_LABEL[day],
  ]
    .filter(Boolean)
    .join(" · ");

  return { isTeacher, teacherId, day, report, teachers, ownName, subtitle };
}
