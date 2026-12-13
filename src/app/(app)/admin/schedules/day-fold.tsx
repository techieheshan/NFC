"use client";

import type { DayOfWeek } from "@prisma/client";
import { DAY_COLORS } from "@/lib/day-colors";
import { DAY_LABEL, DAY_SHORT } from "@/lib/schedule-time";

/** One folded group in the day's colour: the weekly timetable's days and the additional classes' dates look the same. */
export function DayFold({
  day,
  title,
  count,
  open,
  children,
}: {
  day: DayOfWeek;
  /** Defaults to the weekday's name. */
  title?: string;
  count: number;
  open?: boolean;
  children: React.ReactNode;
}) {
  const col = DAY_COLORS[day];
  return (
    <details open={open} className="overflow-hidden rounded-2xl border-2 bg-white" style={{ borderColor: col.edge }}>
      <summary className="flex min-h-16 cursor-pointer items-center gap-3 px-3" style={{ backgroundColor: col.tint, color: col.ink }}>
        <span className="grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold text-white" style={{ backgroundColor: col.solid }}>
          {DAY_SHORT[day]}
        </span>
        <span className="min-w-0 flex-1 text-base font-semibold">{title ?? DAY_LABEL[day]}</span>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-sm font-semibold">
          {count} {count === 1 ? "class" : "classes"}
        </span>
      </summary>
      <ul className="space-y-3 p-3">{children}</ul>
    </details>
  );
}
