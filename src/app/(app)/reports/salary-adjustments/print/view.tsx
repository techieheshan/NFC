"use client";

import { useMemo } from "react";

import { A4View } from "../../_ui/a4-view";
import type { PrintMeta } from "../../_ui/blocks";
import { PORTRAIT } from "../../_ui/geometry";
import { adjustmentFooter, adjustmentSegments, type AdjustmentReport } from "./blocks";

export function AdjustmentPrintView({ report, label, meta, backHref }: { report: AdjustmentReport; label: string; meta: PrintMeta; backHref: string }) {
  const segments = useMemo(() => adjustmentSegments(report, label, meta), [report, label, meta]);
  return <A4View segments={segments} footer={adjustmentFooter(label)} backHref={backHref} geometry={PORTRAIT} />;
}
