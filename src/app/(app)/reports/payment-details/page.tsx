import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";
import { shiftDay } from "@/lib/daily-summary-dates";
import { MAX_CSV_DAYS, RANGE_TOO_LONG, dayLong, monthRange, resolvePaymentRange, weekStart } from "@/lib/payment-details";
import { loadPaymentDetails } from "@/lib/payment-details-query";

import { csvHref, PD_ROUTE, screenHref } from "./links";
import { PaymentDetailsScreen } from "./payment-details-screen";

export const metadata = { title: "Payment details" };

const FIELD = "border-input bg-background h-11 w-full rounded-md border px-3 py-1 text-sm shadow-xs";
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Reports › Payment details: every payment of a month or of up to 31 days, day by day, with its receipt number, as the
 * one-off report script printed it. ADMIN ONLY, guarded twice (the nav access for /reports, then not-found for anyone
 * else — rule 30: the refusal is the not-found screen with none of the data). READ-ONLY: one SELECT, nothing written.
 * By `paidAt` (rule 23: "what came in"), on Colombo days. Filters are searchParams (rule 17), validated once.
 */
export default async function PaymentDetailsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireNavAccess("/reports");
  if (user.role !== "ADMIN") notFound();

  const params = await searchParams;
  const today = colomboNow().date;
  const range = resolvePaymentRange({ month: first(params.month), from: first(params.from), to: first(params.to) }, today);
  const csvRange = resolvePaymentRange({ month: first(params.month), from: first(params.from), to: first(params.to) }, today, MAX_CSV_DAYS);

  const thisMonth = monthRange(today.slice(0, 7))!;
  const lastMonth = monthRange(shiftDay(thisMonth.from, -1).slice(0, 7))!;
  const presets = [
    { label: "Today", from: today, to: today },
    { label: "This week", from: weekStart(today), to: today },
    { label: "This month", from: thisMonth.from, to: today },
    { label: "Last month", from: lastMonth.from, to: lastMonth.to },
  ];
  const isPreset = (p: { from: string; to: string }) => p.from === range.from && p.to === range.to;

  const details = range.ok ? await loadPaymentDetails(range.from, range.to) : null;
  const day = first(params.day);
  const openDay = details?.days.some((d) => d.d === day) ? day! : null;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <Button asChild variant="ghost" className="-ml-3 mb-1 h-11 px-3">
          <Link href="/reports">&larr; Reports</Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">Payment details</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Every payment, day by day, by the day the money came in (Colombo time). Cancelled payments are listed but
          not counted. Up to 31 days on screen and in print; a CSV can cover a whole year.
        </p>
      </div>

      <nav aria-label="Quick ranges" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {presets.map((p) => (
          <Button key={p.label} asChild variant={isPreset(p) ? "default" : "outline"} className="h-12">
            <Link href={screenHref(p.from, p.to)} aria-current={isPreset(p) ? "true" : undefined}>{p.label}</Link>
          </Button>
        ))}
      </nav>

      {/* Keyed on the range (rule 17): the inputs' defaults apply only at mount. */}
      <div key={`${range.from}|${range.to}`} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
        <form method="get" action={PD_ROUTE} className="flex items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1.5">
            <label htmlFor="pd-month" className="block text-sm font-medium">A month</label>
            <input id="pd-month" name="month" type="month" className={FIELD} defaultValue={range.from.slice(0, 7)} />
          </div>
          <Button type="submit" className="h-12 px-5">Show</Button>
        </form>
        <form method="get" action={PD_ROUTE} className="grid grid-cols-2 items-end gap-2">
          <div className="min-w-0 space-y-1.5">
            <label htmlFor="pd-from" className="block text-sm font-medium">From</label>
            <input id="pd-from" name="from" type="date" className={`${FIELD} px-2`} defaultValue={range.from} />
          </div>
          <div className="min-w-0 space-y-1.5">
            <label htmlFor="pd-to" className="block text-sm font-medium">To</label>
            <input id="pd-to" name="to" type="date" className={`${FIELD} px-2`} defaultValue={range.to} />
          </div>
          <Button type="submit" className="col-span-2 h-12">Show these days</Button>
        </form>
      </div>

      {!range.ok ? (
        <div role="alert" className="border-destructive bg-destructive-soft text-destructive space-y-2 rounded-xl border p-4 text-sm">
          <p className="font-semibold">{RANGE_TOO_LONG}</p>
          <p>
            {dayLong(range.from)} to {dayLong(range.to)} is {range.days} days.
            {csvRange.ok ? " The CSV can still be downloaded for it." : " A CSV covers up to 366 days."}
          </p>
          {csvRange.ok && (
            <Button asChild variant="outline" className="h-12">
              <a href={csvHref(csvRange.from, csvRange.to)} download>Download CSV</a>
            </Button>
          )}
        </div>
      ) : (
        <PaymentDetailsScreen details={details!} openDay={openDay} />
      )}
    </div>
  );
}
