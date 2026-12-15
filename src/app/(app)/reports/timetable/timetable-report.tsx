import { friendlyDate } from "@/lib/friendly-date";
import { DAY_COLORS, weekdayOf } from "@/lib/day-colors";
import { HallIcon } from "@/lib/hall-icons";
import type { TimetableReport } from "@/lib/report-timetable";
import { agendaFor } from "@/lib/timetable-agenda";

import { TimetableAgenda } from "./timetable-agenda";

/**
 * Hall × day on a wide screen — read down a column for a day, across a row for a
 * room — and a day-by-day agenda below it, because the grid is 896px wide and a
 * phone would scroll sideways. Both are drawn from the same report.
 */
export function TimetableScreen({
  report,
  today,
  pdf,
}: {
  report: TimetableReport;
  /** "YYYY-MM-DD" in Colombo, decided on the server. */
  today: string;
  pdf: React.ReactNode;
}) {
  const rows = [...report.rows, ...(report.unassigned ? [report.unassigned] : [])];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">
          {report.total} {report.total === 1 ? "class" : "classes"} this week
          {report.unassigned && ` · ${report.unassigned.total} with no hall`}
        </p>
        {pdf}
      </div>

      {/* Below xl the grid would not fit, so the agenda stands in for it. */}
      <TimetableAgenda days={agendaFor(report)} today={today} className="xl:hidden" />

      <div className="hidden overflow-x-auto rounded-xl border xl:block">
        <table className="w-full min-w-4xl text-sm">
          <thead className="bg-muted text-left">
            <tr>
              <th className="p-2 font-medium">Hall</th>
              {report.days.map((d) => (
                <th key={d.date} className="p-2 font-bold text-white" style={{ backgroundColor: DAY_COLORS[weekdayOf(d.date)].solid }}>
                  {d.label}
                  <span className="block text-xs font-normal">{friendlyDate(d.date)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.hall?.id ?? "none"} className="align-top">
                <th scope="row" className="p-2 text-left font-medium whitespace-nowrap">
                  <span className="flex items-center gap-2">
                    {r.hall ? (
                      <HallIcon icon={r.hall.icon} className="size-4" />
                    ) : null}
                    {r.hall?.name ?? "No hall"}
                  </span>
                  <span className="text-muted-foreground block text-xs font-normal">{r.total}/week</span>
                </th>
                {r.cells.map((list, i) => (
                  <td key={report.days[i].date} className="p-2" style={{ backgroundColor: DAY_COLORS[weekdayOf(report.days[i].date)].tint }}>
                    {list.length === 0 ? (
                      <span className="text-muted-foreground opacity-40">·</span>
                    ) : (
                      <ul className="space-y-1.5">
                        {list.map((c) => (
                          <li key={c.key}>
                            <span className="block font-extrabold tabular-nums">{c.startTime}–{c.endTime}</span>
                            <span className="block font-bold">{c.course}</span>
                            <span className="text-muted-foreground block text-xs">
                              {c.teacher}
                              {c.overridden && " · moved here for the day"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td className="text-muted-foreground p-4" colSpan={8}>
                  No classes this week.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
