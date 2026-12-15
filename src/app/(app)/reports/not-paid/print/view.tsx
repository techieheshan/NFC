"use client";

import { useMemo } from "react";

import type { NotPaidReport } from "@/lib/report-not-paid";

import { A4View } from "../../_ui/a4-view";
import type { PrintMeta } from "../../_ui/blocks";
import { PORTRAIT } from "../../_ui/geometry";
import { notPaidFooter, notPaidSegments } from "./blocks";

export function NotPaidPrintView({ report, subtitle, meta, backHref }: { report: NotPaidReport; subtitle: string; meta: PrintMeta; backHref: string }) {
  const segments = useMemo(() => notPaidSegments(report, subtitle, meta), [report, subtitle, meta]);
  return <A4View segments={segments} footer={notPaidFooter(report.label)} backHref={backHref} geometry={PORTRAIT} />;
}
