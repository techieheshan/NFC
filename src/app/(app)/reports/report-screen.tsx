"use client";

import { useState } from "react";
import { Check, Download } from "lucide-react";

import { downloadReportPdf } from "@/components/reports/report-pdf";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { StudentListReport } from "@/lib/report-student-list";

const STATUS: Record<string, { label: string; className: string }> = {
  paid: { label: "Paid", className: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  "not-paid": { label: "Not paid", className: "bg-red-100 text-red-900 border-red-300" },
  free: { label: "Free", className: "bg-muted text-muted-foreground border-border" },
};

/**
 * Results half of the student list report. The PDF is built from these same
 * server-scoped rows, so a teacher's export is their own course and nothing
 * else — there is no second, wider fetch behind the button.
 */
export function ReportScreen({ report }: { report: StudentListReport }) {
  const [exporting, setExporting] = useState(false);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-medium">{report.heading}</h2>
          <p className="text-muted-foreground text-sm">{report.label}</p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={exportPdf} disabled={exporting}>
          <Download className="size-3.5" aria-hidden />
          {exporting ? "Preparing…" : "Download PDF"}
        </Button>
      </div>

      {report.rows.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border p-4 text-sm">
          Nobody is actively enrolled.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground border-b text-left">
              <tr>
                {report.allCourses && <th className="p-3 font-medium">Course</th>}
                <th className="p-3 font-medium">Student</th>
                <th className="p-3 font-medium">Card number</th>
                <th className="p-3 text-right font-medium">{report.label}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {report.rows.map((r) => (
                // The same student appears once per course, so the key is both.
                <tr key={`${r.courseId}:${r.studentId}`}>
                  {report.allCourses && (
                    <td className="p-3">
                      <span className="block max-w-64 whitespace-normal break-words" title={r.course}>{r.course}</span>
                    </td>
                  )}
                  <td className="p-3">{r.name}</td>
                  <td className="p-3 font-mono text-xs">{r.cardNumber ?? "—"}</td>
                  <td className="p-3 text-right">
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS[r.status].className}`}>
                      {STATUS[r.status].label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-muted border-t">
              <tr>
                <td className="p-3 font-medium" colSpan={report.allCourses ? 4 : 3}>
                  <span className="flex flex-wrap items-center gap-3">
                    <span>Registered {report.totals.registered}</span>
                    <Badge variant="secondary">Paid {report.totals.paid}</Badge>
                    <Badge variant="destructive">Not paid {report.totals.notPaid}</Badge>
                    <Badge variant="outline">Free {report.totals.free}</Badge>
                    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                      {report.totals.reconciles ? (
                        <>
                          Registered = Paid + Not paid + Free
                          <Check className="size-3" aria-hidden />
                        </>
                      ) : (
                        "TOTALS DO NOT RECONCILE"
                      )}
                    </span>
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
