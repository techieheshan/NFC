import "server-only";

import { colomboDateValue, colomboRangeUtc } from "@/lib/colombo-time";
import { db } from "@/lib/db";

/*
 * "No attendance": a No-charge month for a student who did not attend that class once in the month it was for. Reports say so,
 * so nobody has to ask why nothing was charged. A No charge given to a student who DID attend gets no note.
 *
 * READ-ONLY and worked out from the attendance marks when the report is drawn; nothing is stored.
 */

type Month = { id: number; studentId: number; courseId: number | null; billingYear: number | null; billingMonth: number | null };

const key = (studentId: number, courseId: number, month: string) => `${studentId}:${courseId}:${month}`;
const ym = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

/** The ids of the given class months that have no attendance mark at all. One query however many rows. */
export async function monthsWithoutAttendance(rows: readonly Month[]): Promise<Set<number>> {
  const asked = rows.flatMap((r) =>
    r.courseId === null || r.billingYear === null || r.billingMonth === null
      ? []
      : [{ id: r.id, studentId: r.studentId, courseId: r.courseId, month: ym(r.billingYear, r.billingMonth) }],
  );
  if (asked.length === 0) return new Set();

  const months = asked.map((r) => r.month).sort();
  const [lastYear, lastMonth] = months.at(-1)!.split("-").map(Number);
  const marks = await db.attendance.findMany({
    where: {
      studentId: { in: [...new Set(asked.map((r) => r.studentId))] },
      courseId: { in: [...new Set(asked.map((r) => r.courseId))] },
      date: {
        gte: colomboDateValue(`${months[0]}-01`),
        lt: colomboDateValue(`${lastMonth === 12 ? ym(lastYear + 1, 1) : ym(lastYear, lastMonth + 1)}-01`),
      },
    },
    select: { studentId: true, courseId: true, date: true },
  });
  const attended = new Set(marks.map((m) => key(m.studentId, m.courseId, m.date.toISOString().slice(0, 7))));
  return new Set(asked.filter((r) => !attended.has(key(r.studentId, r.courseId, r.month))).map((r) => r.id));
}

/** How many of the No-charge months recorded in this range (not cancelled) have no attendance. */
export async function noAttendanceCount(from: string, to: string): Promise<number> {
  const rows = await db.payment.findMany({
    where: { kind: "CLASS", chargeMode: "NO_CHARGE", cancelled: false, courseId: { not: null }, paidAt: colomboRangeUtc(from, to) },
    select: { id: true, studentId: true, courseId: true, billingYear: true, billingMonth: true },
  });
  return (await monthsWithoutAttendance(rows)).size;
}
