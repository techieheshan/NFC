import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";
import { shiftDay } from "@/lib/daily-summary-dates";
import { MONTH_LONG } from "@/lib/calendar-grid";
import { friendlyDate } from "@/lib/friendly-date";
import { MAX_CSV_DAYS, RANGE_TOO_LONG, dayLong, monthRange, resolvePaymentRange, weekStart } from "@/lib/payment-details";
import { loadPaymentDetails } from "@/lib/payment-details-query";

import { Chips, Fold, MonthBar, ReportHeader } from "../_ui/parts";
import { csvHref, PD_ROUTE, screenHref } from "./links";
import { PaymentDetailsScreen } from "./payment-details-screen";
import { RangePicker } from "./range-picker";

export const metadata = { title: "Payment details" };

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

  const month = Number(range.from.slice(5, 7));
  const year = Number(range.from.slice(0, 4));
  const oneMonth = monthRange(range.from.slice(0, 7))!;
  const wholeMonth = range.from === oneMonth.from && (range.to === oneMonth.to || range.to === today);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <ReportHeader title="Payment details" hint="By the day the money came in. Cancelled payments are listed, not counted." />

      <Chips label="Quick ranges" columns="grid-cols-2 sm:grid-cols-4" items={presets.map((p) => ({ text: p.label, href: screenHref(p.from, p.to), on: isPreset(p) }))} />

      <MonthBar
        year={year} month={month} label={wholeMonth ? `${MONTH_LONG[month - 1]} ${year}` : "Choose a month"}
        sub="Whole month" hint="Shows every day of that month." path={PD_ROUTE}
      />

      {/* Keyed on the range (rule 17): the chosen days are state that starts from the address. */}
      <Fold
        key={`${range.from}|${range.to}`} label="Other days" open={!range.ok || (!wholeMonth && !presets.some(isPreset))}
        value={`${friendlyDate(range.from)} to ${friendlyDate(range.to)}`}
      >
        <RangePicker from={range.from} to={range.to} />
      </Fold>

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
