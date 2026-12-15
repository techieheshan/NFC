import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, CircleAlert, Clock, Percent, ReceiptText, Split, Users, Wallet, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { DAY_COLORS } from "@/lib/day-colors";

export const metadata = { title: "Reports" };

const TILE =
  "focus-visible:ring-ring flex h-full min-h-36 w-full flex-col items-start justify-start gap-2 rounded-3xl border-2 p-3 text-left whitespace-normal focus-visible:ring-2 focus-visible:outline-none";

/** Each tile borrows a weekday's swatch: a set of clearly different, non-status colours. */
function tileColors(day: keyof typeof DAY_COLORS) {
  const col = DAY_COLORS[day];
  return { backgroundColor: col.tint, borderColor: col.edge, color: col.ink };
}

function TileBody({ day, icon: Icon, title, blurb }: { day: keyof typeof DAY_COLORS; icon: LucideIcon; title: React.ReactNode; blurb: string }) {
  return (
    <>
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ backgroundColor: DAY_COLORS[day].solid }}>
        <Icon className="size-6" aria-hidden />
      </span>
      <span className="block text-base leading-tight font-bold">{title}</span>
      <span className="block text-xs leading-snug font-medium">{blurb}</span>
    </>
  );
}

function ReportTile(props: { href: string; day: keyof typeof DAY_COLORS; icon: LucideIcon; title: string; blurb: string }) {
  return (
    <Link href={props.href} className={TILE} style={tileColors(props.day)}>
      <TileBody {...props} />
    </Link>
  );
}

/** Tiles only. Each report has its own page under /reports/*, and guards itself. */
export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const user = await requireNavAccess("/reports");
  const isTeacher = user.role === "TEACHER";

  // The student list used to live here: an old bookmark or an old open screen still asks this address for it.
  const params = await searchParams;
  const asked = new URLSearchParams();
  for (const key of ["teacherId", "courseId", "month"]) {
    const v = params[key];
    const one = Array.isArray(v) ? v[0] : v;
    if (one !== undefined) asked.set(key, one);
  }
  if (asked.size > 0) redirect(`/reports/student-list?${asked}`);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
      <nav aria-label="Reports" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <ReportTile href="/reports/student-list" day="MON" icon={Users} title="Student list" blurb="Paid and not paid, month by month" />
        <ReportTile href="/reports/class-schedule" day="TUE" icon={CalendarDays} title="Class schedule" blurb="The weekly classes" />
        <ReportTile href="/reports/timetable" day="WED" icon={Clock} title="Timetable" blurb="One week, hall by hall" />
        {!isTeacher && (
          <>
            <ReportTile href="/reports/not-paid" day="SAT" icon={CircleAlert} title="Not paid" blurb="Who still owes a month" />
            <ReportTile href="/reports/monthly-income" day="FRI" icon={Wallet} title="Month-end" blurb="Shares and expenses for a month" />
          </>
        )}
        {/* The review of what staff recorded as Half or No charge: the admin's, so only the admin sees the way in. */}
        {user.role === "ADMIN" && (
          <Button asChild variant="outline" className={TILE} style={tileColors("THU")}>
            <Link href="/reports/half-no-charge">
              <TileBody day="THU" icon={Percent} title="Half &amp; No charge" blurb="What staff recorded at the counter" />
            </Link>
          </Button>
        )}
        {/* Every payment day by day, with receipt numbers: money detail, so the admin's alone, like the tile above. */}
        {user.role === "ADMIN" && (
          <Button asChild variant="outline" className={TILE} style={tileColors("SUN")}>
            <Link href="/reports/payment-details">
              <TileBody day="SUN" icon={ReceiptText} title="Payment details" blurb="Every payment, day by day" />
            </Link>
          </Button>
        )}
        {/* Who paid or got which part of shared expenses and bonuses: pay data, the admin's alone. */}
        {user.role === "ADMIN" && (
          <Button asChild variant="outline" className={TILE} style={tileColors("MON")}>
            <Link href="/reports/salary-adjustments">
              <TileBody day="MON" icon={Split} title="Salary adjustments" blurb="How money was divided" />
            </Link>
          </Button>
        )}
      </nav>
    </div>
  );
}
