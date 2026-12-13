import "server-only";

import type { UserRole } from "@prisma/client";

import { parseRealDate } from "@/lib/daily-summary-dates";
import { db } from "@/lib/db";
import { buildTimetable, currentColomboDate } from "@/lib/report-timetable";
import { courseScopeFor } from "@/lib/reports";

import { weekLabel } from "./week-label";

/** The one reading of the address, used by the screen and the print page so they cannot differ. */
export async function loadTimetable(user: { id: string; role: UserRole }, params: Record<string, string | string[] | undefined>) {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  const isTeacher = user.role === "TEACHER";
  const today = currentColomboDate();
  // A junk date (2026-13-45) means today, never a crash.
  const anchor = parseRealDate(first(params.date)) ?? today;

  // A teacher's own id comes from the database, never from the query string;
  // their filter cannot be widened, only their own week shown.
  const scope = await courseScopeFor(user);
  const ownTeacherId = scope && "teacherId" in scope ? scope.teacherId : undefined;
  const n = Number(first(params.teacherId));
  const askedTeacher = Number.isInteger(n) && n > 0 ? n : undefined;
  const teacherId = isTeacher ? (ownTeacherId ?? -1) : askedTeacher;

  const [report, teachers] = await Promise.all([
    buildTimetable(anchor, { teacherId }),
    isTeacher ? [] : db.teacher.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const subtitle = [
    `Week of ${weekLabel(report.from, report.to)}`,
    isTeacher ? "your classes" : teachers.find((t) => t.id === teacherId)?.name,
    "resolved hall per day, one-day reassignments included",
  ]
    .filter(Boolean)
    .join(" · ");

  // What goes back into an address: never a teacher's own forced id.
  return { isTeacher, today, anchor, teacherId, askedTeacherId: isTeacher ? undefined : askedTeacher, report, teachers, subtitle };
}
