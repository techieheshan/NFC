"use client";

import Link from "next/link";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import { CalendarSheet } from "@/app/(app)/reports/_ui/pickers";
import { dayLabelShort, shiftDay } from "@/lib/daily-summary-dates";

const href = (date: string) => `/daily-attendance?date=${date}`;

/** ‹ day ›. Tap the day itself for the calendar; nothing after today. */
export function DateStrip({ date, today }: { date: string; today: string }) {
  const arrow = "border-violet-400 bg-violet-100 text-primary grid size-11 shrink-0 place-items-center rounded-xl border";
  return (
    <div className="flex items-center gap-2">
      <Link href={href(shiftDay(date, -1))} aria-label="Previous day" className={arrow}>
        <ChevronLeft className="size-6" aria-hidden />
      </Link>
      <div className="min-w-0 flex-1">
        <CalendarSheet
          key={date}
          value={date}
          max={today}
          title="Choose a day"
          hint="Tap a day."
          hrefFor={href}
          trigger={
            <button type="button" className="border-violet-400 bg-violet-100 text-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-2 text-base font-bold">
              <CalendarDays className="size-5 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{dayLabelShort(date)}</span>
              <ChevronDown className="size-4 shrink-0" aria-hidden />
            </button>
          }
        />
      </div>
      {date < today ? (
        <Link href={href(shiftDay(date, 1))} aria-label="Next day" className={arrow}>
          <ChevronRight className="size-6" aria-hidden />
        </Link>
      ) : (
        <span aria-disabled="true" className={`${arrow} opacity-40`}>
          <ChevronRight className="size-6" aria-hidden />
        </span>
      )}
    </div>
  );
}
