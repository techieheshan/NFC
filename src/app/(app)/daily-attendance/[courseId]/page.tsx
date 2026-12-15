import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, UserRound, X } from "lucide-react";

import { HeadCounts, type HeadKey } from "@/components/attendance/head-counts";
import { MonthStateChip, MonthStateLine } from "@/components/attendance/month-state";
import { requireNavAccess } from "@/lib/authz";
import { colomboNow, to12Hour } from "@/lib/colombo-time";
import { friendlyDate } from "@/lib/friendly-date";
import { classAttendanceDetail, courseScopeFor } from "@/lib/reports";

export const metadata = { title: "Class attendance" };

/**
 * One class, student by student — who came, and who owes.
 *
 * Read-only, and it computes nothing here: the mark is the row the counter
 * wrote, and the payment state is `courseMonthStates`, the same function the
 * Daily Attendance cards count with, so a card's counts and these chips can
 * never disagree. Everyone registered is listed, attended first (earliest arrival
 * first), then the rest A to Z; the three boxes narrow the list. A teacher reaching this page is narrowed to their own
 * courses by `courseScopeFor` inside the library, so asking for someone else's
 * course is a 404 rather than someone else's roster.
 */

function toStr(v: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw !== "" ? raw : undefined;
}

export default async function ClassAttendancePage({
  params,
  searchParams,
}: PageProps<"/daily-attendance/[courseId]">) {
  const user = await requireNavAccess("/daily-attendance");

  const { courseId: raw } = await params;
  const courseId = Number(raw);
  if (!Number.isInteger(courseId) || courseId <= 0) notFound();

  const query = await searchParams;
  const today = colomboNow().date;
  const asked = toStr(query.date);
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today;

  const report = await classAttendanceDetail(courseId, date, await courseScopeFor(user));
  if (!report.found) notFound();

  // Junk in the address means everyone.
  const asksFor = toStr(query.show);
  const show: HeadKey = asksFor === "attended" || asksFor === "absent" ? asksFor : "registered";
  const students = report.students.filter((s) => show === "registered" || s.present === (show === "attended"));

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="bg-primary text-primary-foreground flex items-center gap-3 rounded-2xl p-3 shadow-md">
        <Link href={`/daily-attendance?date=${report.date}`} aria-label="All classes" className="bg-background text-primary grid size-11 shrink-0 place-items-center rounded-xl">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0">
          <h1 className="text-lg leading-snug font-semibold tracking-tight break-words">{report.course}</h1>
          <p className="text-sm">
            {report.teacher} · {friendlyDate(report.date)}
          </p>
        </div>
      </div>

      <HeadCounts
        registered={report.students.length}
        attended={report.present}
        didNotAttend={report.absent}
        pick={{ active: show, href: (key) => `/daily-attendance/${courseId}?date=${report.date}${key === "registered" ? "" : `&show=${key}`}` }}
      />
      <MonthStateLine counts={report.counts} month={report.monthLabel} />
      {report.counts.overdue > 0 && <p className="text-muted-foreground text-xs">Overdue: last month is unpaid too.</p>}

      {students.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border p-6 text-center text-sm">
          {report.students.length === 0 ? "Nobody is actively enrolled in this class." : show === "absent" ? "Everyone attended." : "Nobody has been marked."}
        </p>
      ) : (
        <ul className="space-y-2">
          {students.map((s) => (
            <li key={s.studentId}>
              {/* The whole card opens the student's profile. */}
              <Link href={`/students/${s.studentId}`} className={`focus-visible:ring-ring block space-y-2 rounded-xl border-2 border-l-8 p-3 shadow-sm focus-visible:ring-4 focus-visible:outline-none ${s.present ? "border-emerald-500 bg-emerald-50" : "border-amber-500 bg-amber-50"}`}>
                <span className="flex items-center gap-3">
                  <span className="bg-background size-14 shrink-0 overflow-hidden rounded-xl border">
                    {s.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.photoUrl} alt="" className="size-full object-cover" />
                    ) : (
                      <span className="bg-violet-100 text-primary grid size-full place-items-center">
                        <UserRound className="size-6" aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug font-medium break-words">{s.name}</span>
                    <span className="text-muted-foreground block truncate font-mono text-xs">{s.cardNumber ?? "no card number"}</span>
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  {s.present ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-200 px-2 py-1 text-xs font-bold text-emerald-900">
                      <Check className="size-3.5 shrink-0" aria-hidden />
                      Attended{s.arrivedAt ? ` · ${to12Hour(s.arrivedAt)}` : ""}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-200 px-2 py-1 text-xs font-bold text-amber-900">
                      <X className="size-3.5 shrink-0" aria-hidden />
                      Did not attend
                    </span>
                  )}
                  <MonthStateChip state={s.monthState} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
