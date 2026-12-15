import { requireNavAccess } from "@/lib/authz";
import { DAY_COLORS } from "@/lib/day-colors";
import { hrefWith } from "@/lib/report-href";
import { DAYS, DAY_LABEL } from "@/lib/schedule-time";

import { PdfLink, Chips, ReportHeader } from "../_ui/parts";
import { NamePicker } from "../_ui/pickers";
import { loadClassSchedule } from "./params";
import { ScheduleScreen } from "./schedule-report";

export const metadata = { title: "Class schedule" };

const PATH = "/reports/class-schedule";

export default async function ClassSchedulePage({
  searchParams,
}: PageProps<"/reports/class-schedule">) {
  // All three roles; a TEACHER is narrowed to their own courses in the library.
  const user = await requireNavAccess("/reports");
  const { isTeacher, teacherId, day, report, teachers, ownName } = await loadClassSchedule(user, await searchParams);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <ReportHeader title="Class schedule" hint="The weekly classes, active ones only." />

      {isTeacher ? (
        <p className="rounded-2xl border bg-[#f7f3fd] px-3 py-2 text-sm font-semibold">{ownName ?? "—"}</p>
      ) : (
        <NamePicker
          icon="teacher" label="Teacher" title="Choose a teacher" hint="Shows that teacher's classes." allLabel="All teachers"
          options={teachers.map((t) => ({ id: t.id, title: t.name }))} chosen={teacherId} path={PATH} param="teacherId" keep={{ day }}
        />
      )}

      <Chips
        label="Day"
        columns="grid-cols-4 sm:grid-cols-8"
        items={[
          { text: "All days", href: hrefWith(PATH, { teacherId }), on: !day },
          ...DAYS.map((d) => ({
            text: DAY_LABEL[d].slice(0, 3),
            href: hrefWith(PATH, { teacherId, day: d }),
            on: day === d,
            solid: DAY_COLORS[d].solid,
            tint: DAY_COLORS[d].tint,
            ink: DAY_COLORS[d].ink,
          })),
        ]}
      />

      <ScheduleScreen report={report} pdf={<PdfLink href={hrefWith(`${PATH}/print`, { teacherId, day })} />} />
    </div>
  );
}
