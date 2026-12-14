import { listAdjustments } from "@/app/(app)/salary-adjustments/actions";
import { colomboNow } from "@/lib/colombo-time";
import { monthLabel } from "@/lib/receipts";
import { summarizeAdjustments } from "@/lib/salary-adjustment-report";
import { parsePayrollMonth } from "@/lib/salary-adjustments";

/** One reading of the address for the screen and the print (rule 23): a real month, else the current one. */
export async function loadAdjustmentReport(params: Record<string, string | string[] | undefined>) {
  const raw = Array.isArray(params.month) ? params.month[0] : params.month;
  const [cy, cm] = colomboNow().date.split("-").map(Number);
  const { year, month } = parsePayrollMonth(raw) ?? { year: cy, month: cm };
  const report = summarizeAdjustments(await listAdjustments(year, month));
  return { year, month, value: `${year}-${String(month).padStart(2, "0")}`, label: monthLabel(year, month), report };
}
