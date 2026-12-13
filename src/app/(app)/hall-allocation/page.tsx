import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";
import { db } from "@/lib/db";
import { addDays, clashNotes, dayLabel } from "@/lib/allocation-view";
import { classesForDate } from "@/lib/halls";

import { AllocationScreen } from "./allocation-screen";

export const metadata = { title: "Hall Allocation" };

const FIELD = "border-input bg-background h-11 min-w-0 flex-1 rounded-xl border px-3 text-base shadow-xs";
const STEP = "focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-xl border bg-white focus-visible:ring-2 focus-visible:outline-none";

export default async function HallAllocationPage({
  searchParams,
}: PageProps<"/hall-allocation">) {
  // ADMIN + STAFF from the nav config; every action re-checks.
  await requireNavAccess("/hall-allocation");

  const params = await searchParams;
  const raw = Array.isArray(params.date) ? params.date[0] : params.date;
  // Colombo, not the server clock — "today" on the wall is what staff mean.
  const today = colomboNow().date;
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : today;

  const [classes, halls] = await Promise.all([
    classesForDate(date),
    db.hall.findMany({
      where: { active: true },
      select: { id: true, name: true, icon: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const dateFilter = (
    <div className="space-y-3 rounded-2xl border bg-[#f5f1fc] p-3">
      <div className="flex items-center gap-2">
        <Link href={`/hall-allocation?date=${addDays(date, -1)}`} aria-label="Previous day" className={STEP}>
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <p className="flex-1 text-center text-base font-semibold">
          {dayLabel(date)}
          {date === today && <span className="ml-2 rounded-full bg-[#f1e8fb] px-2 py-0.5 text-xs font-medium text-[#6b2fb3]">Today</span>}
        </p>
        <Link href={`/hall-allocation?date=${addDays(date, 1)}`} aria-label="Next day" className={STEP}>
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      </div>
      <form className="flex items-center gap-2">
        <label htmlFor="date" className="sr-only">Pick a day</label>
        <input id="date" name="date" type="date" className={FIELD} defaultValue={date} />
        <Button type="submit" variant="secondary" className="h-11">Go</Button>
        {date !== today && (
          <Button asChild variant="outline" className="h-11"><Link href="/hall-allocation">Today</Link></Button>
        )}
      </form>
    </div>
  );

  return (
    // Keyed on the date: a new day is a fresh grid, never last day's rows
    // synced into state.
    <div className="mx-auto max-w-3xl">
      <AllocationScreen
        key={date}
        date={date}
        today={today}
        classes={classes}
        halls={halls}
        clashes={clashNotes(classes, halls.map((h) => h.id))}
        dateFilter={dateFilter}
      />
    </div>
  );
}
