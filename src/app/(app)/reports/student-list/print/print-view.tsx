"use client";

import { useMemo } from "react";

import type { StudentListReport } from "@/lib/report-student-list";

import { A4View } from "../../_ui/a4-view";
import { PORTRAIT } from "../../_ui/geometry";
import { footerText, makeSegments, type PrintMeta } from "./blocks";

export function StudentListPrintView({
  report,
  teachers,
  meta,
  backHref,
}: {
  report: StudentListReport;
  teachers: Record<number, string>;
  meta: PrintMeta;
  backHref: string;
}) {
  const segments = useMemo(() => makeSegments(report, teachers, meta), [report, teachers, meta]);
  return <A4View segments={segments} footer={footerText(report.label)} backHref={backHref} geometry={PORTRAIT} />;
}
