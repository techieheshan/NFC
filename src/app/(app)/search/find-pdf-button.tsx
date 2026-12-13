"use client";

import { useState } from "react";
import { Download } from "lucide-react";

import { downloadReportPdf } from "@/components/reports/report-pdf";
import { Button } from "@/components/ui/button";
import { colomboNow } from "@/lib/colombo-time";

import { exportFindStudents } from "./actions";

/**
 * "Download PDF" on Find a student (the old student-search export, restored): the students of the current search, with the active
 * filters printed in the header. The rows come from one guarded server read; the PDF itself is the same `downloadReportPdf` the
 * other reports use (loaded only when the button is tapped). Any failure ends in one plain sentence, never a crash page.
 */
export function FindPdfButton({ params, summary }: { params: { q?: string; school?: string; year?: string; course?: string; status?: string }; summary: string }) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function run() {
    setState("busy");
    try {
      const out = await exportFindStudents(params);
      await downloadReportPdf({
        filename: `xenon-students-${colomboNow().date}.pdf`,
        title: "Student search",
        subtitle: `${summary} · ${out.capped ? `first ${out.rows.length} of ${out.total}` : out.total} student${out.total === 1 ? "" : "s"}`,
        tables: [{ head: out.head, body: out.rows }],
      });
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="outline" className="h-12 gap-2 px-4 text-base" onClick={run} disabled={state === "busy"}>
        <Download className="size-5" aria-hidden />
        {state === "busy" ? "Preparing…" : "Download PDF"}
      </Button>
      {state === "failed" && <p role="status" className="text-sm text-red-700">Couldn&apos;t make the PDF. Try again.</p>}
    </div>
  );
}
