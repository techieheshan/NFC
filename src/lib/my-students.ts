import "server-only";

import type { UserRole } from "@prisma/client";

import { colomboNow } from "@/lib/colombo-time";
import { courseDisplayName } from "@/lib/course-name";
import { db } from "@/lib/db";
import { canSeePaid, countStates, matchesQuery, pickCourse, type Counts, type PayState, type RosterShow } from "@/lib/my-students-view";
import { courseScopeFor } from "@/lib/reports";
import { buildRoster, type RosterStudent } from "@/lib/roster";
import { courseMonthStates } from "@/lib/student-arrears";

/**
 * The My students screen, one class at a time. Scope is `courseScopeFor` / `buildRoster` (database, fail-closed; a teacher's own scope is
 * spread last so the address can never widen it). Paid state is `courseMonthStates` — the one paid rule — and is only read for roles that may
 * see it (`canSeePaid`); for a TEACHER the loader returns no state at all, so the page cannot show what it was never given.
 */
export type RosterRow = RosterStudent & { photoUrl: string | null; state: PayState | null };

export type MyStudentsView = {
  blocked: boolean;
  options: { id: number; label: string; students: number; teacher: string }[];
  selected: { id: number; label: string } | null;
  /** The billing month the paid figures are for (Colombo now). */
  month: { year: number; month: number };
  showPaid: boolean;
  counts: Counts | null;
  droppedCount: number;
  rows: RosterRow[];
};

export async function loadMyStudents(
  user: { id: string; role: UserRole },
  p: { teacherId?: number; courseId?: number; q?: string; show: RosterShow },
): Promise<MyStudentsView> {
  const [y, m] = colomboNow().date.split("-").map(Number);
  const base = { month: { year: y, month: m }, showPaid: canSeePaid(user.role) };
  const scope = await courseScopeFor(user);
  if (scope === null) return { ...base, blocked: true, options: [], selected: null, counts: null, droppedCount: 0, rows: [] };

  const courses = await db.course.findMany({
    where: {
      active: true,
      ...(p.teacherId && !("teacherId" in scope) ? { teacherId: p.teacherId } : {}),
      ...scope, // last: a teacher's own scope always wins
    },
    select: {
      id: true, name: true,
      grade: { select: { label: true } },
      subject: { select: { label: true } },
      classType: { select: { label: true } },
      teacher: { select: { name: true } },
      _count: { select: { enrollments: { where: { status: "ACTIVE" } } } },
    },
    orderBy: { id: "asc" },
  });
  const options = courses.map((c) => ({ id: c.id, label: courseDisplayName(c), students: c._count.enrollments, teacher: c.teacher.name }));
  const chosen = pickCourse(options, p.courseId);
  if (!chosen) return { ...base, blocked: false, options, selected: null, counts: null, droppedCount: 0, rows: [] };

  const roster = await buildRoster(user, { courseId: chosen.id, includeDropped: true });
  const all = roster.courses[0]?.students ?? [];
  const active = all.filter((s) => !s.dropped);
  const dropped = all.filter((s) => s.dropped);

  const states = base.showPaid ? (await courseMonthStates([chosen.id], y, m)).get(chosen.id) ?? new Map<number, PayState>() : null;
  const stateOf = (s: RosterStudent): PayState | null => (states ? states.get(s.id) ?? null : null);

  const counts = base.showPaid ? countStates(active.map((s) => stateOf(s) ?? "notPaid")) : { students: active.length, paid: 0, notYet: 0, free: 0 };

  const shown = (p.show === "dropped" ? dropped : p.show === "notpaid" && states ? active.filter((s) => ["notPaid", "overdue"].includes(stateOf(s) ?? "notPaid")) : active).filter((s) => matchesQuery(s, p.q));

  const photos = shown.length
    ? await db.student.findMany({ where: { id: { in: shown.map((s) => s.id) } }, select: { id: true, photoUrl: true } })
    : [];
  const photoOf = new Map(photos.map((x) => [x.id, x.photoUrl]));

  return {
    ...base,
    blocked: false,
    options,
    selected: { id: chosen.id, label: chosen.label },
    counts,
    droppedCount: dropped.length,
    rows: shown.map((s) => ({ ...s, photoUrl: photoOf.get(s.id) ?? null, state: stateOf(s) })),
  };
}
