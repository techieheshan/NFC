"use client";

import { useState } from "react";
import Link from "next/link";
import { Phone } from "lucide-react";

import { Input } from "@/components/ui/input";
import { accentColor } from "@/lib/day-colors";
import { hrefWith } from "@/lib/report-href";
import type { NotPaidReport } from "@/lib/report-not-paid";
import { courseTitle, hasWords, searchWords } from "@/lib/student-list-view";

/**
 * The collections work-list. All courses: one tile per course. One course, or a search: the students.
 * Every name and count is the server's; the print page shows the same rows.
 */
export function NotPaidScreen({
  report,
  courseId,
  teacherId,
  monthValue,
  pdf,
}: {
  report: NotPaidReport;
  courseId?: number;
  teacherId?: number;
  monthValue: string;
  pdf: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const words = searchWords(query);

  if (report.total === 0) {
    return (
      <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-sm">
        Nobody owes {report.label} for this selection.
      </p>
    );
  }

  const showTiles = !courseId && words.length === 0;
  const rows = showTiles ? [] : report.rows.filter((r) => hasWords(`${r.student} ${r.cardNumber ?? ""} ${r.phone ?? ""} ${r.course} ${r.teacher}`, words));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Input
          type="search"
          aria-label="Search"
          placeholder={courseId ? "Name, card or phone" : "Find student or course"}
          className="h-12 min-w-0 flex-1 text-base"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {pdf}
      </div>

      {courseId && (
        <p className="text-sm font-semibold">
          <Link href={hrefWith("/reports/not-paid", { month: monthValue, teacherId })} className="inline-flex min-h-11 items-center">
            &larr; All courses
          </Link>
        </p>
      )}

      {showTiles ? (
        <>
          <p className="text-sm font-semibold">Tap a course to see who owes.</p>
          <ul className="grid grid-cols-2 gap-2">
            {report.perCourse.map((c) => {
              const col = accentColor(c.courseId);
              return (
                <li key={c.courseId} data-course={c.courseId} className="min-w-0">
                  <Link
                    href={hrefWith("/reports/not-paid", { month: monthValue, teacherId, courseId: c.courseId })}
                    className="flex h-full min-h-28 flex-col justify-between gap-2 rounded-2xl border-2 p-3"
                    style={{ backgroundColor: col.tint, borderColor: col.edge, color: col.ink }}
                  >
                    <span className="min-w-0">
                      <span data-f="course" className="block text-sm leading-snug font-bold break-words">{courseTitle(c.course, c.teacher)}</span>
                      <span data-f="teacher" className="block text-xs break-words">{c.teacher}</span>
                    </span>
                    <span>
                      <span data-f="count" className="text-2xl font-bold tabular-nums">{c.count}</span> <span className="text-xs font-semibold">not paid</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
          {words.length > 0 && <p className="text-muted-foreground text-sm">{rows.length} of {report.total} shown</p>}
          <ul className="divide-y rounded-2xl border bg-white">
            {rows.map((r) => (
              <li key={`${r.studentId}:${r.courseId}`} data-row data-course-name={r.course} data-teacher={r.teacher} className="px-3 py-2">
                <p data-f="student" className="text-sm font-semibold break-words">{r.student}</p>
                <p className="flex flex-wrap items-center justify-between gap-x-3">
                  <span data-f="card" className="text-muted-foreground font-mono text-xs">{r.cardNumber ?? "—"}</span>
                  {r.phone ? (
                    <a href={`tel:${r.phone}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#4C1D95] tabular-nums">
                      <Phone className="size-4" aria-hidden />
                      <span data-f="phone">{r.phone}</span>
                    </a>
                  ) : (
                    <span data-f="phone" className="text-muted-foreground text-sm">—</span>
                  )}
                </p>
                {!courseId && <p className="text-muted-foreground text-xs break-words">{r.course} · {r.teacher}</p>}
              </li>
            ))}
            {rows.length === 0 && <li className="text-muted-foreground p-3 text-sm">Nothing matches.</li>}
          </ul>
        </>
      )}
    </div>
  );
}
