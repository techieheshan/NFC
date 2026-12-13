"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Download } from "lucide-react";

import { downloadReportPdf } from "@/components/reports/report-pdf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accentColor } from "@/lib/day-colors";
import type { StudentListReport } from "@/lib/report-student-list";
import {
  countFor,
  courseGroups,
  courseTitle,
  filterRows,
  hasWords,
  searchWords,
  studentListHref,
  type CourseGroup,
  type ShowFilter,
} from "@/lib/student-list-view";

const STATUS: Record<string, { label: string; className: string }> = {
  paid: { label: "Paid", className: "border-[#1F8A4C] bg-[#E4F5EA] text-[#0F5130]" },
  "not-paid": { label: "Not paid", className: "border-[#E8851C] bg-[#FFE9CF] text-[#6B3200]" },
  free: { label: "Free", className: "bg-muted text-muted-foreground border-border" },
};

/**
 * Results half of the student list report. The PDF is built from these same
 * server-scoped rows, so a teacher's export is their own course and nothing
 * else — there is no second, wider fetch behind the button.
 */
export function ReportScreen({
  report,
  initialShow,
  monthValue,
  teacherId,
  teacherByCourse,
}: {
  report: StudentListReport;
  initialShow: ShowFilter;
  monthValue: string;
  teacherId?: number;
  teacherByCourse: Record<number, string>;
}) {
  const [exporting, setExporting] = useState(false);
  const [show, setShow] = useState<ShowFilter>(initialShow);
  const [query, setQuery] = useState("");

  async function exportPdf() {
    if (!report.heading) return;
    setExporting(true);
    try {
      await downloadReportPdf({
        filename: `xenon-student-list-${report.year}-${String(report.month).padStart(2, "0")}.pdf`,
        title: "Student list — paid / not paid",
        subtitle: `${report.heading} · ${report.label} (Asia/Colombo)`,
        tables: [
          {
            head: report.allCourses
              ? ["Course", "Student", "Card number", "Status"]
              : ["Student", "Card number", "Status"],
            body: report.rows.map((r) =>
              report.allCourses
                ? [r.course, r.name, r.cardNumber ?? "—", STATUS[r.status].label]
                : [r.name, r.cardNumber ?? "—", STATUS[r.status].label],
            ),
          },
          {
            title: "Totals",
            head: ["Registered", "Paid", "Not paid", "Free"],
            body: [[
              report.totals.registered, report.totals.paid,
              report.totals.notPaid, report.totals.free,
            ]],
          },
        ],
      });
    } finally {
      setExporting(false);
    }
  }

  if (!report.heading) {
    return (
      <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-sm">
        {report.blocked
          ? "This login is not linked to a teacher record, so it has no courses."
          : "No courses to report on."}
      </p>
    );
  }

  const words = searchWords(query);
  const searching = words.length > 0;
  const shown = filterRows(report.rows, show, query);
  // All courses: one tile per course. A search also finds courses, by name or teacher.
  const tiles = report.allCourses
    ? courseGroups(report.rows).filter((g) =>
        searching ? hasWords(`${g.course} ${teacherByCourse[g.courseId] ?? ""}`, words) : countFor(g, show) > 0,
      )
    : [];
  const tile = (g: CourseGroup) => (
    <CourseTile
      key={g.courseId}
      group={g}
      show={show}
      teacher={teacherByCourse[g.courseId]}
      href={studentListHref({ month: monthValue, courseId: g.courseId, teacherId, show })}
    />
  );

  return (
    <div className="space-y-3">
      {/* The server's totals. Tapping one lists only those rows. */}
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Show">
        <Total label="Registered" value={report.totals.registered} active={show === "all"} onClick={() => setShow("all")} solid="#6b2fb3" tint="#f1e8fb" ink="#4a1f7d" />
        <Total label="Paid" value={report.totals.paid} active={show === "paid"} onClick={() => setShow("paid")} solid="#1F8A4C" tint="#E4F5EA" ink="#0F5130" />
        <Total label="Not paid" value={report.totals.notPaid} active={show === "not-paid"} onClick={() => setShow("not-paid")} solid="#B45309" tint="#FFE9CF" ink="#6B3200" />
        <Total label="Free" value={report.totals.free} active={show === "free"} onClick={() => setShow("free")} solid="#55516a" tint="#eceaf1" ink="#3f3b52" />
      </div>
      <p className={`flex items-center gap-1 text-xs ${report.totals.reconciles ? "text-muted-foreground" : "text-destructive font-bold"}`}>
        {report.totals.reconciles ? (
          <>
            Registered = Paid + Not paid + Free
            <Check className="size-3" aria-hidden />
          </>
        ) : (
          "TOTALS DO NOT RECONCILE"
        )}
      </p>

      {report.rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border p-4 text-sm">
          Nobody is actively enrolled.
        </p>
      ) : (
        <>
          <div className="flex gap-2">
            <Input
              type="search"
              aria-label={report.allCourses ? "Search student, card number or course" : "Search name or card number"}
              placeholder={report.allCourses ? "Find student or course" : "Name or card number"}
              className="h-12 min-w-0 flex-1 text-base"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Button variant="outline" className="h-12 shrink-0 gap-1.5" onClick={exportPdf} disabled={exporting} aria-label="Download PDF">
              <Download className="size-4" aria-hidden />
              {exporting ? "…" : "PDF"}
            </Button>
          </div>
          {(searching || (!report.allCourses && show !== "all")) && (
            <p className="text-muted-foreground text-xs">
              Listing {shown.length} of {report.rows.length}. The PDF always has every row.
            </p>
          )}

          {!report.allCourses ? (
            shown.length === 0 ? (
              <Nobody />
            ) : (
              <div className="rounded-2xl border bg-white">
                <Rows rows={shown} />
              </div>
            )
          ) : !searching ? (
            tiles.length === 0 ? (
              <Nobody />
            ) : (
              <>
                <h2 className="pt-1 text-sm font-semibold">
                  {tiles.length} {tiles.length === 1 ? "course" : "courses"}. Tap one to see its students.
                </h2>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{tiles.map(tile)}</ul>
              </>
            )
          ) : (
            <>
              {tiles.length > 0 && (
                <>
                  <h2 className="pt-1 text-sm font-semibold">Courses ({tiles.length})</h2>
                  <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{tiles.map(tile)}</ul>
                </>
              )}
              <h2 className="pt-1 text-sm font-semibold">Students ({shown.length})</h2>
              {shown.length === 0 ? (
                <Nobody />
              ) : (
                <div className="rounded-2xl border bg-white">
                  <Rows rows={shown} withCourse />
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Nobody() {
  return <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">Nobody matches.</p>;
}

/** One course: how many students the chosen filter means, and how the course splits into paid, not paid and free. */
function CourseTile({ group, show, teacher, href }: { group: CourseGroup; show: ShowFilter; teacher?: string; href: string }) {
  const col = accentColor(group.courseId);
  const what = show === "all" ? (group.total === 1 ? "student" : "students") : STATUS[show].label.toLowerCase();
  return (
    <li className="min-w-0">
      <Link
        href={href}
        data-course={group.courseId}
        data-name={group.course}
        data-counts={`${group.total}/${group.paid}/${group.notPaid}/${group.free}`}
        className="focus-visible:ring-ring flex h-full flex-col gap-1.5 rounded-2xl border-2 p-2.5 focus-visible:ring-2 focus-visible:outline-none"
        style={{ backgroundColor: col.tint, borderColor: col.edge, color: col.ink }}
      >
        <span className="block text-sm leading-snug font-bold break-words">{courseTitle(group.course, teacher)}</span>
        {teacher && <span className="block text-xs font-medium break-words">{teacher}</span>}
        <span className="mt-auto flex items-baseline gap-1">
          <span className="text-2xl font-bold tabular-nums">{countFor(group, show)}</span>
          <span className="text-xs font-semibold">{what}</span>
        </span>
        <span className="flex h-1.5 overflow-hidden rounded-full bg-white" aria-hidden>
          <span className="bg-[#1F8A4C]" style={{ width: `${(group.paid / group.total) * 100}%` }} />
          <span className="bg-[#E8851C]" style={{ width: `${(group.notPaid / group.total) * 100}%` }} />
          <span className="bg-[#9b97ad]" style={{ width: `${(group.free / group.total) * 100}%` }} />
        </span>
        {show === "all" && (
          <span
            className={`self-start rounded-full px-2 py-0.5 text-xs font-semibold ${group.notPaid > 0 ? "bg-[#FFE9CF] text-[#6B3200]" : "bg-[#E4F5EA] text-[#0F5130]"}`}
          >
            {group.notPaid > 0 ? `${group.notPaid} not paid` : "Nobody owes"}
          </span>
        )}
      </Link>
    </li>
  );
}

function Total({
  label,
  value,
  active,
  onClick,
  solid,
  tint,
  ink,
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  solid: string;
  tint: string;
  ink: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="focus-visible:ring-ring min-h-14 min-w-0 rounded-xl border-2 px-0.5 py-1.5 text-center focus-visible:ring-2 focus-visible:outline-none"
      style={active ? { backgroundColor: solid, borderColor: solid, color: "#ffffff" } : { backgroundColor: tint, borderColor: tint, color: ink }}
    >
      <span className="block text-xl leading-tight font-bold tabular-nums">{value}</span>
      <span className="block text-[11px] leading-tight font-semibold">{label}</span>
    </button>
  );
}

function Rows({ rows, withCourse }: { rows: StudentListReport["rows"]; withCourse?: boolean }) {
  return (
    <ul className="divide-y">
      {rows.map((r) => (
        // The same student appears once per course, so the key is both.
        <li key={`${r.courseId}:${r.studentId}`} data-row className="flex items-center gap-3 px-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium break-words">{r.name}</span>
            {withCourse && <span className="text-muted-foreground block text-xs break-words">{r.course}</span>}
            <span className="text-muted-foreground block font-mono text-xs">{r.cardNumber ?? "—"}</span>
          </span>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS[r.status].className}`}>
            {STATUS[r.status].label}
          </span>
        </li>
      ))}
    </ul>
  );
}
