"use client";

import { useMemo } from "react";

import type { TimetableReport } from "@/lib/report-timetable";

import { A4View } from "../../_ui/a4-view";
import type { PrintMeta } from "../../_ui/blocks";
import { LANDSCAPE } from "../../_ui/geometry";
import { timetableFooter, timetableSegments } from "./blocks";

export function TimetablePrintView({ report, subtitle, meta, backHref }: { report: TimetableReport; subtitle: string; meta: PrintMeta; backHref: string }) {
  const segments = useMemo(() => timetableSegments(report, subtitle, meta), [report, subtitle, meta]);
  return <A4View segments={segments} footer={timetableFooter(report.from, report.to)} backHref={backHref} geometry={LANDSCAPE} />;
}
