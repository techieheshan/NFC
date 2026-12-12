import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";
import { db } from "@/lib/db";
import { RANGE_TOO_LONG, dayLong, resolvePaymentRange } from "@/lib/payment-details";
import { loadPaymentDetails } from "@/lib/payment-details-query";

import { screenHref } from "../links";
import { pdSinhala } from "./fonts";
import { PrintView } from "./print-view";

export const metadata = { title: "Payment details (print)" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Payment details as landscape A4 sheets, for Print or "Save as PDF" in the browser's print window (no PDF library:
 * the server has no browser, and a picture PDF could not be searched). ADMIN ONLY, the same two guards as the screen.
 * A normal page, not a portal (the receipt's old blank-preview bug). Up to 31 days.
 */
export default async function PaymentDetailsPrintPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireNavAccess("/reports");
  if (user.role !== "ADMIN") notFound();

  const params = await searchParams;
  const now = colomboNow();
  const range = resolvePaymentRange({ month: first(params.month), from: first(params.from), to: first(params.to) }, now.date);
  const back = screenHref(range.from, range.to);

  if (!range.ok) {
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        <Button asChild variant="ghost" className="-ml-3 h-12 px-3"><Link href={back}>&larr; Payment details</Link></Button>
        <p role="alert" className="border-destructive bg-destructive-soft text-destructive rounded-xl border p-4 text-sm">
          {RANGE_TOO_LONG} {dayLong(range.from)} to {dayLong(range.to)} is {range.days} days.
        </p>
      </div>
    );
  }

  const [details, me] = await Promise.all([
    loadPaymentDetails(range.from, range.to),
    db.user.findUnique({ where: { id: user.id }, select: { username: true, staff: { select: { name: true } } } }),
  ]);
  const generatedText = new Date().toLocaleString("en-GB", { timeZone: "Asia/Colombo", dateStyle: "long", timeStyle: "short" });
  const meta = { generatedText, generatedBy: me?.staff?.name ?? me?.username ?? user.username };

  return (
    <div className={pdSinhala.variable}>
      <PrintView details={details} meta={meta} backHref={back} />
    </div>
  );
}
