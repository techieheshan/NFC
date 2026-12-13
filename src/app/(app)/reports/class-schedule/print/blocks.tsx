import type { ScheduleReport } from "@/lib/report-class-schedule";
import { formatTime } from "@/lib/schedule-time";

import { bandBlock, emptyBlock, noteBlock, tableBlock, type PrintBlock, type PrintMeta } from "../../_ui/blocks";

/** Column widths add up to the portrait measuring width (729). */
export const SCHEDULE_COLS = [
  { label: "Time", width: 126, cls: "tt" },
  { label: "Course", width: 239, cls: "cn" },
  { label: "Teacher", width: 134 },
  { label: "Hall", width: 92 },
  { label: "Attendance window", width: 138 },
];

export function scheduleSegments(report: ScheduleReport, subtitle: string, meta: PrintMeta): PrintBlock[][] {
  const blocks: PrintBlock[] = [
    bandBlock("Class schedule", `${subtitle} · ${report.total} ${report.total === 1 ? "class" : "classes"} a week`),
    noteBlock("note", "Active classes only; the usual hall of each class.", meta),
  ];
  const days = report.days.filter((d) => d.entries.length > 0);
  if (days.length === 0) blocks.push(emptyBlock("empty", "No active schedules match."));
  for (const d of days) {
    blocks.push(
      tableBlock({
        id: `day-${d.day}`,
        title: `${d.label} — ${d.entries.length} ${d.entries.length === 1 ? "class" : "classes"}`,
        columns: SCHEDULE_COLS,
        rows: d.entries.map((e) => [
          `${formatTime(e.startTime)}–${formatTime(e.endTime)}`,
          e.course,
          e.teacher,
          e.hall?.name ?? "—",
          `${formatTime(e.opens)}–${formatTime(e.closes)}`,
        ]),
      }),
    );
  }
  return [blocks];
}

export const scheduleFooter = "Xenon Institute · Class schedule";
