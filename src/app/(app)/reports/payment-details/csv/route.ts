import { auth } from "@/auth";
import { navItemByHref } from "@/config/nav";
import { colomboNow } from "@/lib/colombo-time";
import { CSV_RANGE_TOO_LONG, MAX_CSV_DAYS, csvFileName, paymentDetailsCsv, resolvePaymentRange } from "@/lib/payment-details";
import { loadPaymentDetails } from "@/lib/payment-details-query";

export const dynamic = "force-dynamic";

/**
 * Reports › Payment details as a CSV (the one-off script's own columns). ADMIN ONLY. A route handler is its own HTTP
 * endpoint, so it checks the session itself: anyone else — not signed in, STAFF, TEACHER, or an admin who still has
 * to change a reset password — gets a plain 404 with no data, the same answer as the page. READ-ONLY.
 * Up to 366 days (a whole year); a longer range is refused in words, never cut.
 */
export async function GET(request: Request) {
  const session = await auth();
  const user = session?.user;
  const reports = navItemByHref("/reports");
  if (!user || user.mustChangePassword || user.role !== "ADMIN" || !reports?.roles.includes(user.role)) {
    return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }

  const params = new URL(request.url).searchParams;
  const range = resolvePaymentRange(
    { month: params.get("month") ?? undefined, from: params.get("from") ?? undefined, to: params.get("to") ?? undefined },
    colomboNow().date,
    MAX_CSV_DAYS,
  );
  if (!range.ok) {
    return new Response(CSV_RANGE_TOO_LONG, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }

  const details = await loadPaymentDetails(range.from, range.to);
  return new Response(paymentDetailsCsv(details.recs), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${csvFileName(range.from, range.to)}"`,
      "Cache-Control": "no-store",
    },
  });
}
