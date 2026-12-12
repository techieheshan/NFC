import "server-only";

import { db } from "@/lib/db";
import { courseDisplayName } from "@/lib/course-name";
import { findStudents, MAX_SHOWN, type FindFilters } from "@/lib/find-students";

/**
 * The old student-search "Download PDF" (it disappeared with Search v2), over the CURRENT results of Find a student.
 * The columns are the old ones: Name, Card number, Grade, Phone, School, Admission, Enrolments. Read-only; the caller
 * guards it (a server action is its own endpoint). Up to MAX_SHOWN students, in the order Find lists them.
 */
export const FIND_PDF_HEAD = ["Name", "Card number", "Grade", "Phone", "School", "Admission", "Enrolments"];

export async function findExportRows(filters: FindFilters): Promise<{ rows: string[][]; total: number; capped: boolean }> {
  const result = await findStudents(filters, MAX_SHOWN);
  if (result.hits.length === 0) return { rows: [], total: result.total, capped: false };
  const extra = await db.student.findMany({
    where: { id: { in: result.hits.map((h) => h.id) } },
    select: {
      id: true,
      phone: true,
      admissionPaid: true,
      enrollments: {
        where: { status: "ACTIVE" },
        select: { course: { select: { name: true, grade: { select: { label: true } }, subject: { select: { label: true } }, classType: { select: { label: true } }, teacher: { select: { name: true } } } } },
        orderBy: { id: "asc" },
      },
    },
  });
  const by = new Map(extra.map((s) => [s.id, s]));
  const rows = result.hits.map((h) => {
    const s = by.get(h.id);
    return [
      h.name,
      h.cardNumber ?? "—",
      h.year ?? "—",
      s?.phone ?? "—",
      h.school ?? "—",
      s?.admissionPaid ? "Paid" : "Owing",
      s?.enrollments.map((e) => courseDisplayName(e.course)).join("; ") || "—",
    ];
  });
  return { rows, total: result.total, capped: result.total > result.hits.length };
}
