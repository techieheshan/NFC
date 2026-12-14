import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, UserRound } from "lucide-react";

import { MonthStateBoxes, MonthStateChip } from "@/components/attendance/month-state";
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
 * Daily Attendance report counts with, so its boxes and these chips can never
 * disagree. It is used to check a head count, so "Came" (earliest arrival first)
 * and "Did not come" (A to Z) are separate lists. A teacher reaching this page is narrowed to their own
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

  // Anything but "absent" in the address means the "Came" list.
  const absent = toStr(query.show) === "absent";
  const shown = report.students.filter((s) => s.present !== absent);
  const tabs = [
    { key: "came", on: !absent, n: report.present, label: "Came", href: `/daily-attendance/${courseId}?date=${report.date}` },
    { key: "absent", on: absent, n: report.absent, label: "Did not come", href: `/daily-attendance/${courseId}?date=${report.date}&show=absent` },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex items-start gap-3">
        <Link href={`/daily-attendance?date=${report.date}`} aria-label="All classes" className="border-input text-primary grid size-11 shrink-0 place-items-center rounded-xl border">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0">
          <h1 className="text-lg leading-snug font-semibold tracking-tight break-words">{report.course}</h1>
          <p className="text-muted-foreground text-sm">
            {report.teacher} · {friendlyDate(report.date)}
          </p>
        </div>
      </div>

      <nav aria-label="Who to show" className="grid grid-cols-2 gap-2">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            replace
            scroll={false}
            aria-current={t.on ? "true" : undefined}
            className={`flex min-h-16 flex-col items-center justify-center rounded-xl border-2 py-1.5 ${t.on ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
          >
            <span className="text-3xl leading-none font-bold tabular-nums">{t.n}</span>
            <span className="mt-1 text-sm font-medium">{t.label}</span>
          </Link>
        ))}
      </nav>
      <p className="text-muted-foreground text-center text-sm">{report.students.length} students in this class</p>

      {shown.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border p-6 text-center text-sm">
          {report.students.length === 0 ? "Nobody is actively enrolled in this class." : absent ? "Everyone came." : "Nobody has been marked."}
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((s) => (
            <li key={s.studentId}>
              {/* The whole row opens the student's profile. */}
              <Link href={`/students/${s.studentId}`} className="bg-card hover:border-primary focus-visible:ring-ring flex min-h-16 items-center gap-3 rounded-xl border p-2 focus-visible:ring-2 focus-visible:outline-none">
                <span className="bg-muted size-14 shrink-0 overflow-hidden rounded-xl border">
                  {s.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.photoUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="text-muted-foreground grid size-full place-items-center">
                      <UserRound className="size-6" aria-hidden />
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug font-medium break-words">{s.name}</span>
                  <span className="text-muted-foreground block truncate font-mono text-xs">{s.cardNumber ?? "no card number"}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {s.present && s.arrivedAt && <span className="text-xs font-semibold tabular-nums">{to12Hour(s.arrivedAt)}</span>}
                  <MonthStateChip state={s.monthState} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {report.students.length > 0 && (
        <details className="rounded-xl border">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">Payments for {report.monthLabel}</summary>
          <div className="border-t p-3">
            <MonthStateBoxes counts={report.counts} />
          </div>
        </details>
      )}
    </div>
  );
}
