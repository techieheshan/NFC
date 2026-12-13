"use client";

import { useState } from "react";
import { Check, Download } from "lucide-react";

import { downloadReportPdf } from "@/components/reports/report-pdf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StudentListReport } from "@/lib/report-student-list";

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
export function ReportScreen({ report }: { report: StudentListReport }) {
  const [exporting, setExporting] = useState(false);
  const [show, setShow] = useState<"all" | "paid" | "not-paid" | "free">("all");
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

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = report.rows.filter(
    (r) =>
      (show === "all" || r.status === show) &&
      words.every((w) => `${r.name} ${r.cardNumber ?? ""}`.toLowerCase().includes(w)),
  );
  // One fold per course, in the order the rows arrive (course, then name). Its chips count the whole course, filtered or not.
  const courses = [...new Map(shown.map((r) => [r.courseId, r.course])).entries()].map(([courseId, course]) => ({
    courseId,
    course,
    rows: shown.filter((r) => r.courseId === courseId),
    total: report.rows.filter((r) => r.courseId === courseId).length,
    notPaid: report.rows.filter((r) => r.courseId === courseId && r.status === "not-paid").length,
  }));

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-base font-semibold break-words">{report.heading}</h2>
        <p className="text-muted-foreground text-sm">{report.label}</p>
      </div>

      {/* The server's totals. Tapping one lists only those rows. */}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Show">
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
          <Input
            type="search"
            aria-label="Search name or card number"
            placeholder="Search name or card number"
            className="h-12 text-base"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button variant="outline" className="h-11 w-full gap-1.5" onClick={exportPdf} disabled={exporting}>
            <Download className="size-4" aria-hidden />
            {exporting ? "Preparing…" : "Download PDF"}
          </Button>
          {(show !== "all" || words.length > 0) && (
            <p className="text-muted-foreground text-xs">
              Listing {shown.length} of {report.rows.length}. The PDF always has every row.
            </p>
          )}

          {shown.length === 0 ? (
            <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">Nobody matches.</p>
          ) : report.allCourses ? (
            <div className="space-y-2">
              {courses.map((c) => (
                // Keyed on searching too, so a search opens the folds that hold a match and clearing it closes them again.
                <details key={`${c.courseId}:${words.length > 0}`} open={words.length > 0 || courses.length === 1} className="rounded-2xl border bg-white">
                  <summary className="cursor-pointer px-3 py-3">
                    <span className="text-sm font-semibold break-words">{c.course}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#f1e8fb] px-2.5 py-0.5 text-xs font-semibold text-[#4a1f7d]">
                        {c.total} {c.total === 1 ? "student" : "students"}
                      </span>
                      {c.notPaid > 0 && (
                        <span className="rounded-full bg-[#FFE9CF] px-2.5 py-0.5 text-xs font-semibold text-[#6B3200]">{c.notPaid} not paid</span>
                      )}
                      {c.rows.length < c.total && <span className="text-muted-foreground text-xs">{c.rows.length} listed below</span>}
                    </span>
                  </summary>
                  <Rows rows={c.rows} />
                </details>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border bg-white">
              <Rows rows={shown} />
            </div>
          )}
        </>
      )}
    </div>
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
      className="focus-visible:ring-ring min-h-16 rounded-2xl border-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none"
      style={active ? { backgroundColor: solid, borderColor: solid, color: "#ffffff" } : { backgroundColor: tint, borderColor: tint, color: ink }}
    >
      <span className="block text-xs font-semibold">{label}</span>
      <span className="block text-2xl font-bold tabular-nums">{value}</span>
    </button>
  );
}

function Rows({ rows }: { rows: StudentListReport["rows"] }) {
  return (
    <ul className="divide-y border-t">
      {rows.map((r) => (
        // The same student appears once per course, so the key is both.
        <li key={`${r.courseId}:${r.studentId}`} data-row className="flex items-center gap-3 px-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium break-words">{r.name}</span>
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
