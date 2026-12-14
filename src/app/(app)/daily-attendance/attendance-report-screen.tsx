"use client";

import Link from "next/link";

import { useState, useTransition } from "react";
import { AlertTriangle, ClipboardList, Download } from "lucide-react";

import { downloadReportPdf } from "@/components/reports/report-pdf";
import { Button } from "@/components/ui/button";
import type { DailyAttendance } from "@/lib/reports";

export function AttendanceReportScreen({
  report,
  filterUi,
}: {
  report: DailyAttendance;
  filterUi: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  const exportPdf = () => {
    setBusy(true);
    startTransition(async () => {
      try {
        await downloadReportPdf({
          filename: `xenon-daily-attendance-${report.date}.pdf`,
          title: "Xenon — Daily Attendance",
          subtitle:
            `${report.date} (${report.dayLabel}) · attendance for the day, ` +
            `payment status for ${report.monthLabel}` +
            (report.scoped ? " · your courses only" : ""),
          tables: [
            {
              head: ["Course", "Teacher", "Session", "Attended", "Absent", "Total", `Paid ${report.monthLabel}`, "Not paid", "Overdue", "Free"],
              body: report.courses.map((c) => [
                c.course, c.teacher, c.sessions.join(" + "),
                c.attended, c.absent, c.total,
                c.states.paid, c.states.notPaid, c.states.overdue, c.states.free,
              ]),
            },
          ],
        });
      } finally {
        setBusy(false);
      }
    });
  };

  const unreconciled = report.courses.filter((c) => !c.statesReconcile).length;

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg leading-tight font-semibold tracking-tight">Daily Attendance</h1>
          {report.scoped && <p className="text-muted-foreground text-xs">Your classes only</p>}
        </div>
        <Button variant="outline" onClick={exportPdf} disabled={busy || report.courses.length === 0} className="h-11 shrink-0 gap-2">
          <Download className="size-4" aria-hidden />
          {busy ? "Preparing…" : "PDF"}
        </Button>
      </div>

      {filterUi}

      {report.courses.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <ClipboardList className="text-muted-foreground mx-auto size-8" aria-hidden />
          <p className="mt-3 font-medium">No classes on this day</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {report.scoped
              ? "None of your courses had a session."
              : "No active schedule for this weekday and no additional classes."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {report.courses.map((c) => (
            <li key={c.courseId}>
              {/* One short row: class, teacher, how many came. It opens that class's own list. */}
              <Link
                href={`/daily-attendance/${c.courseId}?date=${report.date}`}
                className="bg-card hover:border-primary focus-visible:ring-ring flex min-h-16 items-center gap-3 rounded-xl border px-3 py-2.5 focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug font-semibold break-words">{c.course}</span>
                  <span className="text-muted-foreground block truncate text-sm">
                    {c.teacher}
                    {c.sessions.includes("additional") && " · Extra class"}
                  </span>
                </span>
                <span
                  className={`flex w-16 shrink-0 flex-col items-center rounded-lg border py-1.5 ${
                    c.attended > 0 ? "border-violet-300 bg-violet-50 text-violet-900" : "border-border bg-muted text-muted-foreground"
                  }`}
                >
                  <span className="text-2xl leading-none font-bold tabular-nums">{c.attended}</span>
                  <span className="sr-only">came</span>
                  <span className="mt-0.5 text-[11px] leading-tight">of {c.total}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {unreconciled > 0 && (
        <p className="text-destructive flex items-center gap-1 text-xs">
          <AlertTriangle className="size-3" aria-hidden />
          {unreconciled} class(es): the payment counts do not add up.
        </p>
      )}
    </div>
  );
}
