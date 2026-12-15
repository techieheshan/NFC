import { notFound } from "next/navigation";

import { requireNavAccess } from "@/lib/authz";
import { parseMonthParam } from "@/lib/report-half-no-charge";
import { hrefWith } from "@/lib/report-href";
import { buildMonthlyIncome, currentColomboMonth } from "@/lib/report-monthly-income";
import { monthlyIncomeFor } from "@/lib/staff-advance";

import { MonthBar, PdfLink, ReportHeader } from "../_ui/parts";
import { IncomeScreen } from "./income-report";

export const metadata = { title: "Month-end roll-up" };

const PATH = "/reports/monthly-income";

export default async function MonthlyIncomePage({
  searchParams,
}: PageProps<"/reports/monthly-income">) {
  const user = await requireNavAccess("/reports");
  // Institute income — not a teacher's view.
  if (user.role === "TEACHER") notFound();

  const params = await searchParams;
  const raw = Array.isArray(params.month) ? params.month[0] : params.month;
  // A junk month means this month, never an error page.
  const { year, month } = parseMonthParam(raw, currentColomboMonth());

  const report = monthlyIncomeFor(user.role, await buildMonthlyIncome(year, month));
  const monthValue = `${year}-${String(month).padStart(2, "0")}`;

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <ReportHeader title="Month-end" hint="Shares and expenses, by the day the money came in." />
      <MonthBar year={year} month={month} label={report.label} sub="Money received in" hint="The month the money came in." path={PATH} />
      <IncomeScreen report={report} pdf={<PdfLink href={hrefWith(`${PATH}/print`, { month: monthValue })} />} />
    </div>
  );
}
