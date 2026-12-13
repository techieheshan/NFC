import { requireNavAccess } from "@/lib/authz";
import { parseRealDate, shiftDay } from "@/lib/daily-summary-dates";
import { hrefWith } from "@/lib/report-href";

import { Arrow, Chips, PdfLink, ReportHeader } from "../_ui/parts";
import { NamePicker, WeekPicker } from "../_ui/pickers";
import { loadTimetable } from "./params";
import { TimetableScreen } from "./timetable-report";
import { weekLabel } from "./week-label";

export const metadata = { title: "Timetable" };

const PATH = "/reports/timetable";

export default async function TimetablePage({ searchParams }: PageProps<"/reports/timetable">) {
  // All three roles; a TEACHER is narrowed to their own classes in loadTimetable.
  const user = await requireNavAccess("/reports");
  const { isTeacher, today, anchor, askedTeacherId, report, teachers } = await loadTimetable(user, await searchParams);
  const keep = { teacherId: askedTeacherId };
  const week = (delta: number) => {
    const d = parseRealDate(shiftDay(anchor, delta));
    return d ? hrefWith(PATH, { date: d, ...keep }) : null;
  };
  const thisWeek = today >= report.from && today <= report.to;

  return (
    <div className="mx-auto max-w-6xl space-y-3">
      <ReportHeader title="Timetable" hint="The week, class by class, with the hall used that day." />

      <nav aria-label="Week" data-week={report.from} className="flex items-center gap-2">
        <Arrow side="left" label="Previous week" href={week(-7)} />
        <WeekPicker date={anchor} label={weekLabel(report.from, report.to)} path={PATH} keep={keep} />
        <Arrow side="right" label="Next week" href={week(7)} />
      </nav>
      {!thisWeek && <Chips label="This week" columns="grid-cols-1" items={[{ text: "Back to this week", href: hrefWith(PATH, keep), on: false }]} />}

      {!isTeacher && (
        <NamePicker
          icon="teacher" label="Teacher" title="Choose a teacher" hint="Shows that teacher's classes." allLabel="All teachers"
          options={teachers.map((t) => ({ id: t.id, title: t.name }))} chosen={askedTeacherId} path={PATH} param="teacherId" keep={{ date: anchor === today ? undefined : anchor }}
        />
      )}

      <TimetableScreen
        key={`${anchor}|${askedTeacherId ?? ""}`}
        report={report}
        today={today}
        pdf={<PdfLink href={hrefWith(`${PATH}/print`, { date: anchor === today ? undefined : anchor, ...keep })} />}
      />
    </div>
  );
}
