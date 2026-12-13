import "server-only";

import { colomboNow } from "@/lib/colombo-time";
import { db } from "@/lib/db";
import { displayName } from "@/lib/display-name";
import { extraReceiptRef } from "@/lib/extra-payments";
import { friendlyDate } from "@/lib/friendly-date";
import { receiptReference, transactionKey } from "@/lib/receipts";
import { scheduleText, type DayCode } from "@/lib/student-profile-view";

/**
 * The facts the NEW profile shows that `loadStudentProfile` does not carry. Read-only and additive: `loadStudentProfile` and `studentArrears`
 * are untouched and still decide every colour and every owed month; nothing here adds or compares money.
 */
export type ProfileExtras = {
  registered: string;
  /** by courseId */
  courses: Record<number, { since: string; when: string | null }>;
  /** by payment id */
  payments: Record<number, { ref: string; by: string | null; tier: string | null; reason: string | null }>;
  /** `${courseId}:${year}:${month}` of every settled month that was recorded as a Half month */
  halfMonths: string[];
  extras: { id: number; what: string; ref: string; meta: string; total: string; cancelled: boolean }[];
};

const NAME = { select: { username: true, staff: { select: { name: true } } } } as const;

export async function loadProfileExtras(studentId: number): Promise<ProfileExtras> {
  const [student, schedules, pays, extra] = await Promise.all([
    db.student.findUnique({
      where: { id: studentId },
      select: { createdAt: true, enrollments: { select: { courseId: true, createdAt: true } } },
    }),
    db.schedule.findMany({
      where: { active: true, course: { enrollments: { some: { studentId, status: "ACTIVE" } } } },
      select: { courseId: true, dayOfWeek: true, startTime: true, endTime: true, defaultHall: { select: { name: true } } },
      orderBy: { id: "asc" },
    }),
    // ALL of this student's payments, not the newest 100: a receipt number is the LOWEST id of its transaction, so a cut group would show the wrong number.
    db.payment.findMany({
      where: { studentId },
      select: {
        id: true, transactionRef: true, cancelled: true, cancelReason: true, courseId: true, billingYear: true, billingMonth: true, chargeMode: true, kind: true,
        feeTier: { select: { label: true } }, takenBy: NAME,
      },
    }),
    db.extraPayment.findMany({
      where: { studentId },
      select: {
        id: true, total: true, paidAt: true, cancelled: true, takenBy: NAME,
        lines: { select: { label: true, quantity: true }, orderBy: { position: "asc" } },
      },
      orderBy: { paidAt: "desc" },
      take: 20,
    }),
  ]);

  const byGroup = new Map<string, number[]>();
  for (const p of pays) {
    const k = transactionKey(p);
    byGroup.set(k, [...(byGroup.get(k) ?? []), p.id]);
  }

  const bySched = new Map<number, { dayOfWeek: DayCode; startTime: string; endTime: string; hall: string | null }[]>();
  for (const s of schedules) {
    bySched.set(s.courseId, [...(bySched.get(s.courseId) ?? []), { dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime, hall: s.defaultHall?.name ?? null }]);
  }

  const courses: ProfileExtras["courses"] = {};
  for (const e of student?.enrollments ?? []) {
    courses[e.courseId] = { since: friendlyDate(colomboNow(e.createdAt).date), when: scheduleText(bySched.get(e.courseId) ?? []) };
  }

  const payments: ProfileExtras["payments"] = {};
  const half = new Set<string>();
  for (const p of pays) {
    payments[p.id] = {
      ref: receiptReference(byGroup.get(transactionKey(p)) ?? [p.id]),
      by: displayName(p.takenBy),
      tier: p.feeTier?.label ?? null,
      reason: p.cancelReason,
    };
    if (p.kind === "CLASS" && !p.cancelled && p.chargeMode === "HALF" && p.courseId && p.billingYear && p.billingMonth) half.add(`${p.courseId}:${p.billingYear}:${p.billingMonth}`);
  }

  return {
    registered: student ? friendlyDate(colomboNow(student.createdAt).date) : "",
    courses,
    payments,
    halfMonths: [...half],
    extras: extra.map((x) => ({
      id: x.id,
      what: x.lines.map((l) => `${l.quantity} × ${l.label}`).join(", ") || "Extra payment",
      ref: extraReceiptRef(x.id),
      meta: `${friendlyDate(colomboNow(x.paidAt).date)} · ${extraReceiptRef(x.id)} · by ${displayName(x.takenBy)}${x.cancelled ? " · cancelled" : ""}`,
      total: Number(String(x.total)).toFixed(2),
      cancelled: x.cancelled,
    })),
  };
}
