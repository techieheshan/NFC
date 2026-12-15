"use client";

import Link from "next/link";

import { useState, useTransition } from "react";
import { AlertTriangle, ChevronRight, ClipboardList, Download } from "lucide-react";

import { HeadCounts } from "@/components/attendance/head-counts";
import { MonthStateLine } from "@/components/attendance/month-state";
import { downloadReportPdf } from "@/components/reports/report-pdf";
import { Badge } from "@/components/ui/badge";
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
              head: ["Course", "Teacher", "Session", "Registered", "Attended", "Did not attend", `Paid ${report.monthLabel}`, "Not paid", "Overdue", "Free"],
              body: report.courses.map((c) => [
                c.course, c.teacher, c.sessions.join(" + "),
                c.total, c.attended, c.absent,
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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg leading-tight font-semibold tracking-tight">Daily Attendance</h1>
          {report.scoped && <p className="text-muted-foreground text-xs">Your classes only</p>}
        </div>
        <Button onClick={exportPdf} disabled={busy || report.courses.length === 0} className="h-11 shrink-0 gap-2">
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
        <>
          {/*
            One card per course instead of a seven-column table: the table made a
            phone scroll sideways. Same cards in a grid on wider screens, so there
            is one layout to keep right rather than two.
          */}
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {report.courses.map((c) => (
              <li key={c.courseId}>
                {/* The whole card opens that class's own list: who came, who did
                    not, and who owes. */}
                <Link
                  href={`/daily-attendance/${c.courseId}?date=${report.date}`}
                  className="bg-card focus-visible:ring-ring border-primary block overflow-hidden rounded-2xl border-2 shadow-md focus-visible:ring-4 focus-visible:outline-none"
                >
                  <div className="bg-primary text-primary-foreground flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-lg leading-snug font-semibold break-words">{c.course}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-sm">
                        {c.teacher}
                        {c.sessions.includes("additional") && (
                          <Badge variant="secondary">Additional</Badge>
                        )}
                      </p>
                    </div>
                    <ChevronRight className="size-6 shrink-0" aria-hidden />
                  </div>

                  <div className="space-y-2.5 p-3">

                    <HeadCounts registered={c.total} attended={c.attended} didNotAttend={c.absent} />

                    <MonthStateLine counts={c.states} month={report.monthLabel} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {unreconciled > 0 && (
            <p className="text-destructive flex items-center gap-1 text-xs">
              <AlertTriangle className="size-3" aria-hidden />
              {unreconciled} class(es): the payment counts do not add up.
            </p>
          )}
        </>
      )}
    </div>
  );
}
