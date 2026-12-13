"use client";

import { Download } from "lucide-react";
import { useState } from "react";

import { downloadReportPdf } from "@/components/reports/report-pdf";

/** Downloads exactly the rows on screen (the server already scoped and filtered them), so a teacher's file holds only their own class. */
export function RosterPdfButton({
  filename, title, subtitle, head, body,
}: { filename: string; title: string; subtitle: string; head: string[]; body: string[][] }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy || body.length === 0}
      onClick={async () => {
        setBusy(true);
        try {
          await downloadReportPdf({ filename, title, subtitle, tables: [{ title, head, body }] });
        } finally {
          setBusy(false);
        }
      }}
      className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[13px] font-semibold text-[#4a237a] disabled:opacity-50"
    >
      <Download className="size-4" aria-hidden />
      {busy ? "Preparing…" : "Download PDF"}
    </button>
  );
}
