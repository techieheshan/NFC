import "server-only";

import { normalizeCardNumber } from "@/lib/card-uid";
import { courseDisplayName } from "@/lib/course-name";
import { db } from "@/lib/db";
import { digitsOf, looksLikeNumber, matchName, words } from "@/lib/name-match";
import { currentColomboMonth } from "@/lib/report-not-paid";
import { SETTLED_PAYMENT_WHERE } from "@/lib/student-arrears";

/**
 * Search › Find a student. READ-ONLY: plain queries, nothing written; callers apply their own role guard.
 *
 * Order of work, so it stays fast for several thousand students: the FILTERS narrow in the database (school, year,
 * course, has an active class); the typed words are then matched in memory on the few columns needed (a cheap
 * "contains" test first, the forgiving matcher only on what is left); the month status is worked out only for the rows
 * that will be shown, unless a status filter needs it for all.
 *
 * The month status is the NOT-PAID REPORT's rule (`buildNotPaid`), for the current Colombo month, on billing month
 * (rule 23): a student OWES when an ACTIVE enrolment in an ACTIVE course, on a tier that is not free, has no settled
 * payment for this month (`SETTLED_PAYMENT_WHERE`: a cancelled payment never clears a month; a Half or No-charge month
 * is settled). PAID when they have at least one such enrolment and owe on none. FREE otherwise: every class free, or
 * no active class at all (the same "no enrolment reads as Free" quirk the payment screens have).
 */

export type MonthStatus = "paid" | "owes" | "free";
export type StatusFilter = "active" | "owes" | "free";

export type FindFilters = {
  q?: string;
  school?: string;
  gradeId?: number;
  courseId?: number;
  status?: StatusFilter;
};

export type FindHit = {
  id: number;
  name: string;
  cardNumber: string | null;
  school: string | null;
  /** The grade of the student's first active class ("Year"), as the old search showed it. */
  year: string | null;
  photoUrl: string | null;
  status: MonthStatus;
  /** Found only by forgiving one or two letters. */
  close: boolean;
};

export type FindResult = { total: number; hits: FindHit[]; searched: boolean };

/** How many rows one page shows; "Show more" adds this many, up to MAX_SHOWN. */
export const PAGE_SIZE = 50;
export const MAX_SHOWN = 500;

export const hasFindFilter = (f: FindFilters) => Boolean((f.q && words(f.q).length) || f.school || f.gradeId || f.courseId || f.status);

const STATUS_VALUES: StatusFilter[] = ["active", "owes", "free"];

/** Every value from the address validated ONCE (rule 23): junk is dropped, never an error. */
export function parseFindParams(p: Record<string, string | string[] | undefined>): FindFilters & { show: number } {
  const one = (v: string | string[] | undefined) => {
    const raw = Array.isArray(v) ? v[0] : v;
    return typeof raw === "string" && raw.trim() !== "" ? raw.trim().slice(0, 100) : undefined;
  };
  const id = (v: string | string[] | undefined) => {
    const n = Number(one(v));
    return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : undefined;
  };
  const status = one(p.status) as StatusFilter | undefined;
  const show = Number(one(p.show));
  return {
    q: one(p.q),
    school: one(p.school),
    gradeId: id(p.year),
    courseId: id(p.course),
    status: status && STATUS_VALUES.includes(status) ? status : undefined,
    show: Number.isInteger(show) && show > PAGE_SIZE ? Math.min(Math.ceil(show / PAGE_SIZE) * PAGE_SIZE, MAX_SHOWN) : PAGE_SIZE,
  };
}

type Candidate = {
  id: number;
  name: string;
  cardNumber: string | null;
  phone: string | null;
  nic: string | null;
  school: string | null;
  photoUrl: string | null;
};

/**
 * Does the typed text match this student, and how well? Numbers match part of the card number (digits only, so
 * "0186 0001 2000" finds 0186-0001-2000) or the END of the phone number. Text matches the name (forgiving), or part
 * of the card number or the NIC as typed, as the old search did.
 */
export function matchCandidate(q: string, c: Pick<Candidate, "name" | "cardNumber" | "phone" | "nic">): { close: boolean; cost: number } | null {
  const raw = q.trim().toLowerCase();
  if (looksLikeNumber(q)) {
    const d = digitsOf(q);
    if (c.cardNumber && digitsOf(c.cardNumber).includes(d)) return { close: false, cost: 0 };
    if (c.phone && digitsOf(c.phone).endsWith(d)) return { close: false, cost: 0 };
  }
  const plain = normalizeCardNumber(raw);
  if (plain.length >= 3 && c.cardNumber && c.cardNumber.toLowerCase().includes(plain)) return { close: false, cost: 0 };
  if (plain.length >= 3 && c.nic && c.nic.toLowerCase().includes(plain)) return { close: false, cost: 0 };
  if (looksLikeNumber(q)) return null; // a number is a card or a phone, never a name
  const m = matchName(q, c.name);
  return m ? { close: m.kind === "close", cost: m.cost } : null;
}

/** The current month's status for each student, by the Not-paid report's rule. */
export async function monthStatuses(studentIds: number[], at = currentColomboMonth()): Promise<Map<number, MonthStatus>> {
  const out = new Map<number, MonthStatus>(studentIds.map((id) => [id, "free"]));
  if (studentIds.length === 0) return out;
  const [enrolments, paid] = await Promise.all([
    db.enrollment.findMany({
      where: { status: "ACTIVE", studentId: { in: studentIds }, course: { active: true } },
      select: { studentId: true, courseId: true, feeTier: { select: { multiplier: true } } },
    }),
    db.payment.findMany({
      where: { ...SETTLED_PAYMENT_WHERE, studentId: { in: studentIds }, billingYear: at.year, billingMonth: at.month },
      select: { studentId: true, courseId: true },
    }),
  ]);
  const settled = new Set(paid.map((p) => `${p.studentId}:${p.courseId}`));
  for (const e of enrolments) {
    if (Number(String(e.feeTier.multiplier)) === 0) continue; // free tier owes nothing, ever
    if (!settled.has(`${e.studentId}:${e.courseId}`)) out.set(e.studentId, "owes");
    else if (out.get(e.studentId) !== "owes") out.set(e.studentId, "paid");
  }
  return out;
}

export async function findStudents(filters: FindFilters, show: number = PAGE_SIZE): Promise<FindResult> {
  if (!hasFindFilter(filters)) return { total: 0, hits: [], searched: false };

  const candidates: Candidate[] = await db.student.findMany({
    where: {
      ...(filters.school ? { school: { equals: filters.school, mode: "insensitive" as const } } : {}),
      ...(filters.gradeId || filters.courseId || filters.status === "active"
        ? {
            enrollments: {
              some: {
                status: "ACTIVE" as const,
                ...(filters.courseId ? { courseId: filters.courseId } : {}),
                ...(filters.gradeId ? { course: { gradeId: filters.gradeId } } : {}),
              },
            },
          }
        : {}),
    },
    select: { id: true, name: true, cardNumber: true, phone: true, nic: true, school: true, photoUrl: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  let matched: { c: Candidate; close: boolean; cost: number }[];
  const q = filters.q && words(filters.q).length ? filters.q : null;
  if (q) {
    matched = [];
    for (const c of candidates) {
      const m = matchCandidate(q, c);
      if (m) matched.push({ c, ...m });
    }
    // exact first (by name), then close names, the nearest first
    matched.sort((a, b) => Number(a.close) - Number(b.close) || a.cost - b.cost || a.c.name.localeCompare(b.c.name) || a.c.id - b.c.id);
  } else {
    matched = candidates.map((c) => ({ c, close: false, cost: 0 }));
  }

  let statuses: Map<number, MonthStatus>;
  if (filters.status === "owes" || filters.status === "free") {
    statuses = await monthStatuses(matched.map((m) => m.c.id));
    matched = matched.filter((m) => statuses.get(m.c.id) === filters.status);
  }
  const total = matched.length;
  const page = matched.slice(0, Math.min(show, MAX_SHOWN));
  statuses ??= await monthStatuses(page.map((m) => m.c.id));

  const years = await db.enrollment.findMany({
    where: { status: "ACTIVE", studentId: { in: page.map((m) => m.c.id) } },
    select: { studentId: true, course: { select: { grade: { select: { label: true } } } } },
    orderBy: { id: "asc" },
  });
  const yearOf = new Map<number, string>();
  for (const y of years) if (!yearOf.has(y.studentId)) yearOf.set(y.studentId, y.course.grade.label);

  return {
    total,
    searched: true,
    hits: page.map(({ c, close }) => ({
      id: c.id,
      name: c.name,
      cardNumber: c.cardNumber,
      school: c.school,
      year: yearOf.get(c.id) ?? null,
      photoUrl: c.photoUrl,
      status: statuses.get(c.id) ?? "free",
      close,
    })),
  };
}

/** Only the count, for the filter pull-up's "Show N students". */
export async function countStudents(filters: FindFilters): Promise<number> {
  return (await findStudents(filters, 0)).total;
}

/** What the filter pull-up offers: the schools students actually have, the active years (grades) and courses. */
export async function findFilterOptions() {
  const [schools, grades, courses] = await Promise.all([
    db.student.findMany({ where: { school: { not: null } }, select: { school: true }, distinct: ["school"] }),
    db.grade.findMany({ where: { active: true }, select: { id: true, label: true }, orderBy: { label: "asc" } }),
    db.course.findMany({
      where: { active: true },
      select: {
        id: true, name: true,
        grade: { select: { label: true } },
        subject: { select: { label: true } },
        classType: { select: { label: true } },
        teacher: { select: { name: true } },
      },
      orderBy: { id: "asc" },
    }),
  ]);
  const uniqueSchools = new Map<string, string>();
  for (const s of schools) {
    const v = s.school?.trim();
    if (v && !uniqueSchools.has(v.toLowerCase())) uniqueSchools.set(v.toLowerCase(), v);
  }
  return {
    schools: [...uniqueSchools.values()].sort((a, b) => a.localeCompare(b)),
    grades,
    courses: courses.map((c) => ({ id: c.id, label: courseDisplayName(c) })).sort((a, b) => a.label.localeCompare(b.label)),
  };
}
