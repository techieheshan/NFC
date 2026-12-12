"use server";

import { requireOperationalAccess } from "@/lib/authz";
import { countStudents, parseFindParams } from "@/lib/find-students";
import { findStudentByIdentifier, type StudentBrief } from "@/lib/students";

/**
 * Resolve a tapped or scanned card to a student, for the profile front door.
 *
 * Read-only, and guarded like every other read here: an open card-to-student
 * endpoint would let anyone turn a stolen card into a name. Normalisation is
 * `findStudentByIdentifier`'s job, so a typed number and a scanned one land on
 * the same row (AGENTS.md rule 12).
 */
export async function resolveCard(input: {
  cardUid?: string;
  cardNumber?: string;
}): Promise<StudentBrief | null> {
  await requireOperationalAccess();
  return findStudentByIdentifier(input);
}

/**
 * Search v2: how many students the filters in the pull-up would show, for its "Show N students" button. Read-only,
 * guarded like the lookup above. The input is untrusted, so it goes through the same validation as the address.
 */
export async function countFindStudents(input: { q?: string; school?: string; year?: string; course?: string; status?: string }): Promise<number> {
  await requireOperationalAccess();
  const p = parseFindParams({ q: input.q, school: input.school, year: input.year, course: input.course, status: input.status });
  return countStudents({ q: p.q, school: p.school, gradeId: p.gradeId, courseId: p.courseId, status: p.status });
}
