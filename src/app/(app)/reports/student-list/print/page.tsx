import Link from "next/link";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { db } from "@/lib/db";
import { parseMonthParam } from "@/lib/report-half-no-charge";
import { buildStudentList, currentColomboMonth, reportableCourses } from "@/lib/report-student-list";
import { monthKey, studentListHref } from "@/lib/student-list-view";

import { pdSinhala } from "../../payment-details/print/fonts";
import { StudentListPrintView } from "./print-view";

export const metadata = { title: "Student list (print)" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const toId = (v: string | string[] | undefined) => {
  const n = Number(first(v));
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/**
 * The Student list as A4 sheets, for Print or "Save as PDF" in the browser's print window, in the look of Payment details.
 * The same guard and the same builder as the screen, so a TEACHER gets their own courses only, whatever the address says.
 */
export default async function StudentListPrintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireNavAccess("/reports");
  const params = await searchParams;
  const teacherId = toId(params.teacherId);
  const courseId = toId(params.courseId);
  const { year, month } = parseMonthParam(first(params.month), currentColomboMonth());
  const back = studentListHref({ month: monthKey(year, month), courseId, teacherId });

  const [report, { courses }, me] = await Promise.all([
    buildStudentList(user, { courseId, teacherId, year, month }),
    reportableCourses(user, teacherId),
    db.user.findUnique({ where: { id: user.id }, select: { username: true, staff: { select: { name: true } } } }),
  ]);

  if (!report.heading) {
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        <Button asChild variant="ghost" className="-ml-3 h-12 px-3"><Link href={back}>&larr; Student list</Link></Button>
        <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-sm">No courses to report on.</p>
      </div>
    );
  }

  const teachers = Object.fromEntries(courses.map((c) => [c.id, c.teacher.name]));
  const generatedText = new Date().toLocaleString("en-GB", { timeZone: "Asia/Colombo", dateStyle: "long", timeStyle: "short" });
  const meta = { generatedText, generatedBy: me?.staff?.name ?? me?.username ?? user.username };

  return (
    <div className={pdSinhala.variable}>
      <StudentListPrintView report={report} teachers={teachers} meta={meta} backHref={back} />
    </div>
  );
}
