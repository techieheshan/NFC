"use client";

import { useMemo } from "react";

import type { ScheduleReport } from "@/lib/report-class-schedule";

import { A4View } from "../../_ui/a4-view";
import type { PrintMeta } from "../../_ui/blocks";
import { PORTRAIT } from "../../_ui/geometry";
import { scheduleFooter, scheduleSegments } from "./blocks";

export function SchedulePrintView({ report, subtitle, meta, backHref }: { report: ScheduleReport; subtitle: string; meta: PrintMeta; backHref: string }) {
  const segments = useMemo(() => scheduleSegments(report, subtitle, meta), [report, subtitle, meta]);
  return <A4View segments={segments} footer={scheduleFooter} backHref={backHref} geometry={PORTRAIT} />;
}
