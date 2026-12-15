/**
 * How the Student list screen arranges rows the server has already decided. Nothing here decides who paid:
 * it only groups, counts and filters the `status` each row arrives with.
 */

export type ShowFilter = "all" | "paid" | "not-paid" | "free";

type Row = { courseId: number; course: string; name: string; cardNumber: string | null; status: "paid" | "not-paid" | "free" };

export type CourseGroup = { courseId: number; course: string; total: number; paid: number; notPaid: number; free: number };

/** Junk in the address means "everyone" (AGENTS rule 23). */
export function parseShow(raw: string | undefined): ShowFilter {
  return raw === "paid" || raw === "not-paid" || raw === "free" ? raw : "all";
}

/** One entry per course, in the order the rows arrive. Grouped by id: two courses may share a name. */
export function courseGroups(rows: readonly Row[]): CourseGroup[] {
  const groups = new Map<number, CourseGroup>();
  for (const r of rows) {
    let g = groups.get(r.courseId);
    if (!g) groups.set(r.courseId, (g = { courseId: r.courseId, course: r.course, total: 0, paid: 0, notPaid: 0, free: 0 }));
    g.total += 1;
    if (r.status === "paid") g.paid += 1;
    else if (r.status === "not-paid") g.notPaid += 1;
    else g.free += 1;
  }
  return [...groups.values()];
}

/** How many of a course's students the chosen filter means. */
export function countFor(g: CourseGroup, show: ShowFilter): number {
  return show === "all" ? g.total : show === "paid" ? g.paid : show === "not-paid" ? g.notPaid : g.free;
}

export function searchWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

export function hasWords(text: string, words: readonly string[]): boolean {
  const t = text.toLowerCase();
  return words.every((w) => t.includes(w));
}

export function filterRows<R extends Row>(rows: readonly R[], show: ShowFilter, query: string): R[] {
  const words = searchWords(query);
  return rows.filter((r) => (show === "all" || r.status === show) && hasWords(`${r.name} ${r.cardNumber ?? ""}`, words));
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** The month before (-1) or after (+1), or null outside the years the address accepts (2000 to 2100). */
export function stepMonth(year: number, month: number, delta: -1 | 1): { year: number; month: number } | null {
  const n = year * 12 + (month - 1) + delta;
  const next = { year: Math.floor(n / 12), month: (n % 12) + 1 };
  return next.year < 2000 || next.year > 2100 ? null : next;
}

export function studentListHref(q: { month: string; courseId?: number; teacherId?: number; show?: ShowFilter }): string {
  const p = new URLSearchParams();
  if (q.courseId) p.set("courseId", String(q.courseId));
  if (q.teacherId) p.set("teacherId", String(q.teacherId));
  p.set("month", q.month);
  if (q.show && q.show !== "all") p.set("show", q.show);
  return `/reports/student-list?${p}`;
}

/** The printable document of the same month, teacher and course. It always has every row, so no `show`. */
export function studentListPrintHref(q: { month: string; courseId?: number; teacherId?: number }): string {
  const p = new URLSearchParams();
  if (q.courseId) p.set("courseId", String(q.courseId));
  if (q.teacherId) p.set("teacherId", String(q.teacherId));
  p.set("month", q.month);
  return `/reports/student-list/print?${p}`;
}

/** A composed course name ends with "(Teacher)"; the tile shows the teacher on its own line. */
export function courseTitle(course: string, teacher: string | undefined): string {
  const tail = teacher ? ` (${teacher})` : "";
  return tail && course.endsWith(tail) && course.length > tail.length ? course.slice(0, -tail.length) : course;
}
