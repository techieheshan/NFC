import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Gift, ReceiptText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { formatCents } from "@/lib/cents";
import { adjustmentStory } from "@/lib/salary-adjustment-report";

import { MonthBar, ReportHeader } from "../_ui/parts";
import { loadAdjustmentReport } from "./params";

export const metadata = { title: "Salary adjustments report" };

const PATH = "/reports/salary-adjustments";
const TONES = {
  Cost: { Icon: ReceiptText, edge: "border-[#f3c77a]", head: "bg-[#fdf0d5] text-[#854d0e]" },
  Bonus: { Icon: Gift, edge: "border-[#8fd3a8]", head: "bg-[#def7e6] text-[#166534]" },
};

/**
 * Reports > Salary adjustments: what happened to each adjustment's money in one payroll month, in words a teacher can follow when
 * the admin shows it. ADMIN only, guarded twice (rule 30), read-only. The month is the only choice.
 */
export default async function AdjustmentReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireNavAccess("/reports");
  if (user.role !== "ADMIN") notFound();
  const { year, month, value, label, report } = await loadAdjustmentReport(await searchParams);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <ReportHeader title="Salary adjustments" hint="What happened to the money, by payroll month." />
      <MonthBar year={year} month={month} label={label} sub="Payroll month" hint="Tap a month." path={PATH} />

      {report.items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm">Nothing in {label}.</p>
      ) : (
        <>
          {report.items.map((item) => {
            const s = adjustmentStory(item);
            const tone = TONES[s.kind];
            return (
              <section key={item.id} aria-label={s.title} className={`overflow-hidden rounded-xl border-2 ${tone.edge}`}>
                <h2 className={`flex items-center gap-2 px-3 py-2.5 text-sm font-semibold ${tone.head}`}>
                  <tone.Icon className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">{s.kind}: {s.title}</span>
                </h2>
                <dl className="text-sm">
                  {s.lines.map((l, i) => (
                    <div key={i} className="flex justify-between gap-3 border-b px-3 py-2">
                      <dt className="min-w-0 break-words">{l.label}</dt>
                      <dd className="shrink-0 tabular-nums">{formatCents(l.cents)}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-3 px-3 py-2 font-bold">
                    <dt>{s.totalLabel}</dt>
                    <dd className="tabular-nums">{formatCents(s.total)}</dd>
                  </div>
                </dl>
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
