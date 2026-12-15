import { notFound } from "next/navigation";

import { requireNavAccess } from "@/lib/authz";
import { hrefWith } from "@/lib/report-href";

import { MonthBar, PdfLink, ReportHeader, Tile } from "../_ui/parts";
import { NamePicker } from "../_ui/pickers";
import { NotPaidScreen } from "./not-paid-report";
import { loadNotPaid } from "./params";

export const metadata = { title: "Not paid" };

const PATH = "/reports/not-paid";

export default async function NotPaidPage({ searchParams }: PageProps<"/reports/not-paid">) {
  const user = await requireNavAccess("/reports");
  // A collections tool over everyone's money — not a teacher's view.
  if (user.role === "TEACHER") notFound();

  const { year, month, monthValue, courseId, teacherId, report, teachers, options } = await loadNotPaid(await searchParams);
  const keep = { courseId, teacherId };

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <ReportHeader title="Not paid" hint="Who still owes the month. Free students are never listed." />

      <MonthBar year={year} month={month} label={report.label} sub="Billing month" hint="The month the fee is for." path={PATH} keep={keep} />

      <div className="grid grid-cols-2 gap-2">
        <NamePicker
          icon="teacher" label="Teacher" title="Choose a teacher" hint="Shows that teacher's courses." allLabel="All teachers"
          options={teachers.map((t) => ({ id: t.id, title: t.name }))} chosen={teacherId} path={PATH} param="teacherId" keep={{ month: monthValue }}
        />
        <NamePicker
          icon="course" label="Course" title="Choose a course" hint="Shows who owes that course." allLabel="All courses"
          options={options.filter((c) => !teacherId || c.teacherId === teacherId).map((c) => ({ id: c.id, title: c.title, sub: c.sub }))}
          chosen={courseId} path={PATH} param="courseId" keep={{ month: monthValue, teacherId }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Tile label="Not paid" value={report.total} color="orange" />
        <Tile label={report.perCourse.length === 1 ? "Course" : "Courses"} value={report.perCourse.length} color="slate" />
      </div>

      <NotPaidScreen
        key={`${monthValue}|${courseId ?? ""}|${teacherId ?? ""}`}
        report={report}
        courseId={courseId}
        monthValue={monthValue}
        teacherId={teacherId}
        pdf={<PdfLink href={hrefWith(`${PATH}/print`, { month: monthValue, ...keep })} />}
      />
    </div>
  );
}
