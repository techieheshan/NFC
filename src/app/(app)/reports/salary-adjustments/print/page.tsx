import { notFound } from "next/navigation";

import { requireNavAccess } from "@/lib/authz";

import { pdSinhala } from "../../payment-details/print/fonts";
import { printMeta } from "../../_ui/print-meta";
import { loadAdjustmentReport } from "../params";
import { AdjustmentPrintView } from "./view";

export const metadata = { title: "Salary adjustments (print)" };

/** The same month as A4 sheets, for Print or "Save as PDF": the same guard and the same reading of the address as the screen. */
export default async function AdjustmentReportPrintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireNavAccess("/reports");
  if (user.role !== "ADMIN") notFound();
  const { value, label, report } = await loadAdjustmentReport(await searchParams);
  return (
    <div className={pdSinhala.variable}>
      <AdjustmentPrintView report={report} label={label} meta={await printMeta(user)} backHref={`/reports/salary-adjustments?month=${value}`} />
    </div>
  );
}
