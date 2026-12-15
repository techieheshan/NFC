import { notFound } from "next/navigation";

import { requireNavAccess } from "@/lib/authz";
import { parseMonthParam } from "@/lib/report-half-no-charge";
import { hrefWith } from "@/lib/report-href";
import { buildMonthlyIncome, currentColomboMonth } from "@/lib/report-monthly-income";
import { monthlyIncomeFor } from "@/lib/staff-advance";

import { pdSinhala } from "../../payment-details/print/fonts";
import { printMeta } from "../../_ui/print-meta";
import { IncomePrintView } from "./view";

export const metadata = { title: "Month-end (print)" };

/** The month-end roll-up as A4 sheets: the same guard and builder as the screen. */
export default async function MonthlyIncomePrintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireNavAccess("/reports");
  if (user.role === "TEACHER") notFound();
  const params = await searchParams;
  const raw = Array.isArray(params.month) ? params.month[0] : params.month;
  const { year, month } = parseMonthParam(raw, currentColomboMonth());
  const report = monthlyIncomeFor(user.role, await buildMonthlyIncome(year, month));
  return (
    <div className={pdSinhala.variable}>
      <IncomePrintView report={report} meta={await printMeta(user)} backHref={hrefWith("/reports/monthly-income", { month: `${year}-${String(month).padStart(2, "0")}` })} />
    </div>
  );
}
