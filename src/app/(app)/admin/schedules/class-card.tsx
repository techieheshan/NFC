"use client";

import type { DayOfWeek } from "@prisma/client";
import { DoorOpen } from "lucide-react";

import { DAY_COLORS } from "@/lib/day-colors";
import { hallColor } from "@/lib/hall-colors";
import { HallIcon } from "@/lib/hall-icons";
import { attendanceWindow, formatTime } from "@/lib/schedule-time";

import type { HallOption } from "./actions";

/** The one class card, shared by the weekly timetable and the additional classes so both read the same way. */
export function ClassCard({
  day,
  row,
  hall,
  sub,
  chip,
  note,
  dimmed,
  children,
}: {
  day: DayOfWeek;
  row: { course: string; startTime: string; endTime: string; attendanceOpensBeforeMin: number; attendanceClosesBeforeMin: number };
  hall: HallOption | null;
  /** The line under the course name. */
  sub: string;
  /** A small grey label beside the time ("Off", "Past"). */
  chip?: string;
  note?: string | null;
  dimmed?: boolean;
  /** The action buttons. */
  children: React.ReactNode;
}) {
  const col = DAY_COLORS[day];
  const room = hall ? hallColor(hall.id) : null;
  const w = attendanceWindow(row);
  return (
    <li
      className={`overflow-hidden rounded-2xl border bg-white ${dimmed ? "opacity-70" : ""}`}
      style={{ borderLeft: `8px solid ${dimmed ? "#c9c6d1" : col.solid}` }}
    >
      <div className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full px-3 py-1 text-base font-bold tabular-nums" style={{ backgroundColor: col.tint, color: col.ink }}>
            {formatTime(row.startTime)} – {formatTime(row.endTime)}
          </span>
          {chip && <span className="rounded-full bg-[#eceaf1] px-2.5 py-0.5 text-xs font-semibold text-[#4a4658]">{chip}</span>}
        </div>
        <p className="mt-2 text-base leading-snug font-semibold break-words">{row.course}</p>
        <p className="text-muted-foreground text-sm">{sub}</p>
        {note && <p className="mt-1 text-sm break-words">{note}</p>}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span
            className="flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold"
            style={room ? { backgroundColor: room.tint, color: room.ink } : { backgroundColor: "#FFE9CF", color: "#6B3200" }}
          >
            {hall ? <HallIcon icon={hall.icon} className="size-4" /> : <DoorOpen className="size-4" aria-hidden />}
            {hall ? hall.name : "No hall yet"}
          </span>
          {/* The attendance window this class implies, so staff can sanity-check the offsets without opening the form. */}
          <span className="text-muted-foreground text-xs tabular-nums">
            marks {w.opens}–{w.closes}
          </span>
        </div>

        <div className="mt-3 flex gap-2">{children}</div>
      </div>
    </li>
  );
}
