import Link from "next/link";
import { Ban, ChevronDown, ChevronRight, Download, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { to12Hour } from "@/lib/colombo-time";
import { dayLong, dayShort, money, type DayStats, type PaymentDetails, type PaymentRec } from "@/lib/payment-details";

import { csvHref, printHref, screenHref } from "./links";

/**
 * The phone-friendly body of Payment details: five tiles, a day list (tap a day to see its payments, one day at a time
 * so a month never renders 2,000 rows at once), and the tier table. Every figure is the server's; nothing is added up
 * here. No table wider than the screen: rows are stacked cards.
 */
export function PaymentDetailsScreen({ details, openDay }: { details: PaymentDetails; openDay: string | null }) {
  const { from, to, grand } = details;
  return (
    <div className="space-y-6">
      <p className="text-sm font-medium">
        {from === to ? dayLong(from) : `${dayLong(from)} to ${dayLong(to)}`}
      </p>

      <Tiles st={grand} />
      {grand.canc > 0 && (
        <p className="text-destructive flex items-center gap-1.5 text-sm">
          <Ban className="size-4 shrink-0" aria-hidden />
          {grand.canc} cancelled payment {grand.canc === 1 ? "row" : "rows"}, Rs. {money(grand.cancAmt)}, not counted.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button asChild className="h-12">
          <Link href={printHref(from, to)}><Printer className="size-4" aria-hidden /> Print or save as PDF</Link>
        </Button>
        <Button asChild variant="outline" className="h-12">
          <a href={csvHref(from, to)} download><Download className="size-4" aria-hidden /> Download CSV</a>
        </Button>
      </div>

      <section className="space-y-2">
        <h2 className="font-medium">Summary by day</h2>
        <ul className="space-y-2">
          {details.days.map(({ d, list, st }) => {
            const open = d === openDay;
            const empty = list.length === 0;
            return (
              <li key={d} id={`day-${d}`} className="rounded-xl border">
                {empty ? (
                  <div className="text-muted-foreground flex min-h-12 items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>{dayLong(d)}</span>
                    <span>No payments</span>
                  </div>
                ) : (
                  <Link
                    href={open ? screenHref(from, to) : `${screenHref(from, to, d)}#day-${d}`}
                    aria-expanded={open}
                    className="flex min-h-12 items-center gap-2 px-3 py-2 text-sm"
                  >
                    {open ? <ChevronDown className="size-4 shrink-0" aria-hidden /> : <ChevronRight className="size-4 shrink-0" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{dayLong(d)}</span>
                      <span className="text-muted-foreground block text-xs">
                        {st.rows} {st.rows === 1 ? "payment" : "payments"} · {st.receipts} {st.receipts === 1 ? "receipt" : "receipts"}
                        {st.canc > 0 && <span className="text-destructive"> · {st.canc} cancelled</span>}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{money(st.total)}</span>
                  </Link>
                )}
                {open && <DayRows list={list} st={st} d={d} />}
              </li>
            );
          })}
        </ul>
        <div className="bg-muted flex min-h-12 items-center justify-between rounded-xl px-3 text-sm font-semibold">
          <span>Total, {grand.rows} payments · {grand.receipts} receipts</span>
          <span className="tabular-nums">{money(grand.total)}</span>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">Class fees by tier</h2>
        {details.tiers.length === 0 ? (
          <p className="text-muted-foreground text-sm">No class fees in this range.</p>
        ) : (
          <table className="w-full overflow-hidden rounded-xl border text-sm">
            <thead className="bg-muted text-left">
              <tr>
                <th className="p-3 font-medium">Tier</th>
                <th className="p-3 text-right font-medium">Payments</th>
                <th className="p-3 text-right font-medium">Rs.</th>
              </tr>
            </thead>
            <tbody>
              {details.tiers.map((t) => (
                <tr key={t.label} className="border-t">
                  <td className="p-3">{t.label}</td>
                  <td className="p-3 text-right tabular-nums">{t.n}</td>
                  <td className="p-3 text-right tabular-nums">{money(t.c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-muted-foreground text-xs">
          Full / Half / 25% is the student&apos;s fee tier; &ldquo;half month&rdquo; and &ldquo;no charge&rdquo; mark a
          month recorded as half or free. Receipt numbers are the ones printed on receipts (XN-…).
        </p>
      </section>
    </div>
  );
}

function Tiles({ st }: { st: DayStats }) {
  const tiles = [
    { label: "Total collected", value: `Rs. ${money(st.total)}`, wide: true },
    { label: "Class fees", value: money(st.cls) },
    { label: "Admission", value: money(st.adm) },
    { label: "Smart card", value: money(st.card) },
    { label: "Payments / receipts", value: `${st.rows} / ${st.receipts}` },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {tiles.map((t) => (
        <div key={t.label} className={`rounded-xl border p-3 ${t.wide ? "bg-primary text-primary-foreground col-span-2 sm:col-span-1" : ""}`}>
          <dt className={`text-xs ${t.wide ? "" : "text-muted-foreground"}`}>{t.label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DayRows({ list, st, d }: { list: PaymentRec[]; st: DayStats; d: string }) {
  // rows of one receipt share a shade; decided before rendering
  const bands = list.reduce<number[]>((acc, r, i) => {
    acc.push(i === 0 ? 1 : r.group === list[i - 1].group ? acc[i - 1] : acc[i - 1] ^ 1);
    return acc;
  }, []);
  return (
    <div className="border-t px-2 pb-2">
      <ol className="divide-y">
        {list.map((r, i) => {
          const band = bands[i];
          return (
            <li key={r.id} className={`px-1 py-2 text-sm ${r.cancelled ? "bg-destructive-soft" : band ? "bg-muted" : ""}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-primary font-semibold">{r.receipt}</span>
                <span className="text-muted-foreground text-xs">{to12Hour(r.t)}</span>
                <span className={`ml-auto font-semibold tabular-nums ${r.cancelled ? "line-through" : ""}`}>{money(r.cents)}</span>
              </div>
              <div className="font-medium break-words">{r.student}</div>
              <div className="text-muted-foreground text-xs break-words">
                {r.forWhat}
                {r.kind === "CLASS" && <> · {r.month} · {r.tier}</>}
                {r.mode === "HALF" && " · half month"}
                {r.mode === "NO_CHARGE" && " · no charge"}
              </div>
              <div className="text-muted-foreground text-xs">Card {r.card} · taken by {r.takenBy}</div>
              {r.cancelled && (
                <div className="text-destructive mt-1 flex items-center gap-1 text-xs font-semibold">
                  <Ban className="size-3.5 shrink-0" aria-hidden /> Cancelled, not counted{r.cancelReason ? `: ${r.cancelReason}` : ""}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex justify-between border-t px-1 pt-2 text-sm font-semibold">
        <span>Total for {dayShort(d)} (cancelled not counted)</span>
        <span className="tabular-nums">{money(st.total)}</span>
      </div>
    </div>
  );
}
