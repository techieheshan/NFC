import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Plus, Users } from "lucide-react";

import { MonthBar } from "@/app/(app)/reports/_ui/parts";
import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";
import { monthLabel } from "@/lib/receipts";
import { parsePayrollMonth } from "@/lib/salary-adjustments";

import { listAdjustments } from "./actions";
import { AdjustmentList } from "./adjustment-list";

export const metadata = { title: "Salary adjustments" };

const toStr = (v: string | string[] | undefined) => {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw !== "" ? raw : undefined;
};

/** ADMIN only. The nav guard first, then not-found for anyone else (rule 30). One validated month drives the query AND the form (rule 23). */
export default async function SalaryAdjustmentsPage({ searchParams }: PageProps<"/salary-adjustments">) {
  const user = await requireNavAccess("/salary-adjustments");
  if (user.role !== "ADMIN") notFound();

  const asked = parsePayrollMonth(toStr((await searchParams).month));
  const [cy, cm] = colomboNow().date.split("-").map(Number);
  const { year, month } = asked ?? { year: cy, month: cm };
  const value = `${year}-${String(month).padStart(2, "0")}`;
  const rows = await listAdjustments(year, month);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Salary adjustments</h1>
        <Button asChild className="min-h-11 gap-1.5"><Link href="/salary-adjustments/new"><Plus className="size-4" aria-hidden />New</Link></Button>
      </div>
      <MonthBar year={year} month={month} label={monthLabel(year, month)} sub="Payroll month" hint="Tap a month." path="/salary-adjustments" />
      {/* Keyed on the month (rule 17): another month is a fresh render, never props synced into state. */}
      <AdjustmentList key={value} rows={rows} label={monthLabel(year, month)} />
      {rows.some((r) => !r.cancelled) && (
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="h-12 flex-1 gap-2"><Link href={`/reports/salary-adjustments/print?month=${value}`}><Download className="size-4" aria-hidden />Report (PDF)</Link></Button>
          {rows.some((r) => !r.cancelled && r.people.some((x) => x.kind === "staff")) && (
            <Button asChild variant="outline" className="h-12 flex-1 gap-2"><Link href={`/salary-adjustments/staff?month=${value}`}><Users className="size-4" aria-hidden />Staff list</Link></Button>
          )}
        </div>
      )}
    </div>
  );
}
