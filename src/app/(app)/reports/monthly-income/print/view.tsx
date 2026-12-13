"use client";

import { useMemo } from "react";

import type { MonthlyIncome } from "@/lib/report-monthly-income";

import { A4View } from "../../_ui/a4-view";
import type { PrintMeta } from "../../_ui/blocks";
import { PORTRAIT } from "../../_ui/geometry";
import { incomeFooter, incomeSegments } from "./blocks";

export function IncomePrintView({ report, meta, backHref }: { report: MonthlyIncome; meta: PrintMeta; backHref: string }) {
  const segments = useMemo(() => incomeSegments(report, meta), [report, meta]);
  return <A4View segments={segments} footer={incomeFooter(report.label)} backHref={backHref} geometry={PORTRAIT} />;
}
