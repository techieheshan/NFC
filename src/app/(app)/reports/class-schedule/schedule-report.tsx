import { DAY_COLORS } from "@/lib/day-colors";
import { HallIcon } from "@/lib/hall-icons";
import type { ScheduleReport } from "@/lib/report-class-schedule";
import { formatTime } from "@/lib/schedule-time";

/** Renders the schedule the server already scoped; the print page uses the same rows. */
export function ScheduleScreen({ report, pdf }: { report: ScheduleReport; pdf: React.ReactNode }) {
  if (report.total === 0) {
    return (
      <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-sm">
        {report.blocked
          ? "This login is not linked to a teacher record, so it has no classes."
          : "No active schedules match."}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">
          {report.total} active {report.total === 1 ? "class" : "classes"} a week
        </p>
        {pdf}
      </div>

      {report.days.map((d) => {
        const col = DAY_COLORS[d.day as keyof typeof DAY_COLORS];
        return (
          <section key={d.day} data-day={d.label} className="overflow-hidden rounded-2xl border-2" style={{ borderColor: col.edge }}>
            <header className="flex items-center justify-between gap-2 px-3 py-2 text-white" style={{ backgroundColor: col.solid }}>
              <h2 className="text-base font-bold">{d.label}</h2>
              <span className="text-sm font-semibold">
                {d.entries.length === 0 ? "no classes" : `${d.entries.length} ${d.entries.length === 1 ? "class" : "classes"}`}
              </span>
            </header>
            {d.entries.length === 0 ? (
              <p className="text-muted-foreground px-3 py-2 text-sm">Nothing scheduled.</p>
            ) : (
              <ul className="space-y-2 p-2">
                {d.entries.map((e) => (
                  <li key={e.id} data-row className="rounded-xl px-3 py-2" style={{ backgroundColor: col.tint, color: col.ink }}>
                    <p data-f="time" className="text-base font-bold tabular-nums">
                      {formatTime(e.startTime)}–{formatTime(e.endTime)}
                    </p>
                    <p data-f="course" className="text-sm leading-snug font-bold break-words">{e.course}</p>
                    <p data-f="teacher" className="text-sm break-words">{e.teacher}</p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-semibold">
                      <span data-f="hall" className="flex items-center gap-1">
                        {e.hall ? (
                          <>
                            <HallIcon icon={e.hall.icon} className="size-3.5" />
                            {e.hall.name}
                          </>
                        ) : (
                          "no hall"
                        )}
                      </span>
                      <span data-f="window" className="tabular-nums">
                        attendance {formatTime(e.opens)}–{formatTime(e.closes)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
