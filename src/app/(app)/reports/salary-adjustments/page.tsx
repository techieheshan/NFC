import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, GraduationCap, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { formatCents } from "@/lib/cents";
import { signed } from "@/lib/salary-adjustment-report";

import { MonthBar, ReportHeader } from "../_ui/parts";
import { loadAdjustmentReport } from "./params";

export const metadata = { title: "Salary adjustments report" };

const PATH = "/reports/salary-adjustments";
const GROUPS = [
  { kind: "teacher", title: "Teachers", Icon: GraduationCap, edge: "border-[#8fd3a8]", head: "bg-[#def7e6] text-[#166534]" },
  { kind: "staff", title: "Staff", Icon: Users, edge: "border-[#8ecae6]", head: "bg-[#e0f2fe] text-[#075985]" },
] as const;

/**
 * Reports > Salary adjustments: how one payroll month's money was divided. ADMIN only, guarded twice (rule 30), read-only.
 * The month is the only choice; the PDF is the print page for the same month.
 */
export default async function AdjustmentReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireNavAccess("/reports");
  if (user.role !== "ADMIN") notFound();
  const { year, month, value, label, report } = await loadAdjustmentReport(await searchParams);
  const { totals } = report;
  const figures = [
    { name: "People pay", cents: totals.peoplePay },
    { name: "People get", cents: totals.peopleGet },
    { name: "Xenon pays", cents: totals.xenonPays },
    { name: "Xenon keeps", cents: totals.xenonKeeps },
  ].filter((f) => f.cents !== 0);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <ReportHeader title="Salary adjustments" hint="How shared expenses and bonuses were divided, by payroll month." />
      <MonthBar year={year} month={month} label={label} sub="Payroll month" hint="Tap a month." path={PATH} />

      {report.items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm">Nothing in {label}.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2">
            {figures.map((f) => (
              <div key={f.name} className="rounded-2xl bg-[#f1e8fb] px-3 py-2 text-[#4a1f7d]">
                <dt className="text-xs font-medium">{f.name}</dt>
                <dd className="text-lg font-bold tabular-nums">{formatCents(f.cents)}</dd>
              </div>
            ))}
          </dl>

          {GROUPS.map((g) => {
            const listed = report.people.filter((p) => p.kind === g.kind);
            if (listed.length === 0) return null;
            return (
              <section key={g.kind} aria-label={g.title} className={`overflow-hidden rounded-xl border-2 ${g.edge}`}>
                <h2 className={`flex items-center gap-2 px-3 py-2.5 text-sm font-semibold ${g.head}`}>
                  <g.Icon className="size-4 shrink-0" aria-hidden />
                  {g.title}
                </h2>
                <ul className="divide-y">
                  {listed.map((p) => (
                    <li key={p.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <span className="min-w-0 break-words">{p.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{signed(p.net, formatCents)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}

          <Button asChild className="h-12 w-full gap-2 text-base">
            <Link href={`${PATH}/print?month=${value}`}><Download className="size-4" aria-hidden />Download PDF</Link>
          </Button>
        </>
      )}
    </div>
  );
}
