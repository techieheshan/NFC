import { notFound } from "next/navigation";

import { requireNavAccess } from "@/lib/authz";
import { buildHalfNoChargeReport, parseModeFilter, parseMonthParam } from "@/lib/report-half-no-charge";
import { hrefWith } from "@/lib/report-href";
import { currentColomboMonth } from "@/lib/report-monthly-income";

import { Chips, Fold, MonthBar, ReportHeader } from "../_ui/parts";

import { HalfNoChargeScreen } from "./half-no-charge-report";

export const metadata = { title: "Half and No-charge months" };

const ROUTE = "/reports/half-no-charge";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Half and No-charge months, for the ADMIN who reviews what staff recorded. READ-ONLY, and
 * guarded twice: the nav access for /reports, then `notFound()` for everyone but ADMIN (a refusal
 * is a not-found screen with none of the data — rule 30). Filters are searchParams, so each is a
 * fresh server render (rule 17); each is validated ONCE, and the one value is used for the query
 * and for what is shown, so junk in the address is ignored rather than rendering an empty report.
 */
export default async function HalfNoChargePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireNavAccess("/reports");
  if (user.role !== "ADMIN") notFound();

  const params = await searchParams;
  const now = currentColomboMonth();
  const { year, month } = parseMonthParam(first(params.month), now);

  const report = await buildHalfNoChargeReport({
    year,
    month,
    mode: parseModeFilter(first(params.mode)),
    staffId: first(params.staff) ?? null,
  });
  const monthValue = `${year}-${String(month).padStart(2, "0")}`;
  const mode = report.mode === "HALF" ? "half" : report.mode === "NO_CHARGE" ? "nocharge" : undefined;
  const staff = report.staffId ?? undefined;
  const thisMonth = year === now.year && month === now.month;

  // Each choice is a link built from the VALIDATED values (rule 23), so junk in the address is not carried on.
  return (
    <div className="mx-auto max-w-5xl space-y-3">
      <ReportHeader title="Half and No-charge months" hint="What staff recorded at the counter. Cancelled receipts are shown greyed and counted nowhere." />

      <MonthBar year={year} month={month} label={report.label} sub="Recorded in" hint="The month it was recorded in." path={ROUTE} keep={{ staff, mode }} />
      {!thisMonth && <Chips label="This month" columns="grid-cols-1" items={[{ text: "This month", href: ROUTE, on: false }]} />}

      <div className="space-y-1">
        <p className="text-muted-foreground text-xs font-bold">Show</p>
        <Chips
          label="Show"
          columns="grid-cols-3"
          items={[
            { text: "Both", href: hrefWith(ROUTE, { month: monthValue, staff }), on: !mode },
            { text: "Half month", href: hrefWith(ROUTE, { month: monthValue, staff, mode: "half" }), on: mode === "half" },
            { text: "No charge", href: hrefWith(ROUTE, { month: monthValue, staff, mode: "nocharge" }), on: mode === "nocharge" },
          ]}
        />
      </div>

      {/* Keyed on the person, so it closes again once one is picked. */}
      <Fold key={staff ?? "all"} label="Taken by" value={report.staffOptions.find((o) => o.id === staff)?.name ?? "Everyone"}>
        <Chips
          label="Taken by"
          columns="grid-cols-2 sm:grid-cols-4"
          items={[
            { text: "Everyone", href: hrefWith(ROUTE, { month: monthValue, mode }), on: !staff },
            ...report.staffOptions.map((o) => ({ text: o.name, href: hrefWith(ROUTE, { month: monthValue, mode, staff: o.id }), on: staff === o.id })),
          ]}
        />
      </Fold>

      <HalfNoChargeScreen report={report} />
    </div>
  );
}
