import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";
import { db } from "@/lib/db";
import { friendlyDate } from "@/lib/friendly-date";
import { buildPayslips } from "@/lib/payslips";
import { getPayslipShow } from "@/lib/settings";

import { PrintButton } from "./print-button";
import { PayslipSheet } from "./sheet";

export const metadata = { title: "Payslip" };

function toStr(v: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw !== "" ? raw : undefined;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Payslips as paper: ONE A4 page per teacher.
 *
 * `?teacherId=` prints one teacher's sheet; omitting it prints every teacher
 * who has a slip for the month, one page each with a page break between them —
 * so a single print run produces a stack that can be handed out individually.
 *
 * ADMIN + STAFF only: staff hand slips out, which is the same reasoning that
 * lets them see individual slips but not institute profit. A TEACHER reaching
 * this URL gets a 404 — their own slip is the /payslips screen, and a
 * pick-any-teacher print is exactly what they must not have.
 *
 * The figures come from `buildPayslips` with `includeInstitute: false`, i.e.
 * the same frozen-percent computation the teacher's own view uses. There is no
 * second formula here to drift out of step, and institute profit is not merely
 * hidden from the sheet — it is never computed.
 */
export default async function VoucherPage({ searchParams }: PageProps<"/payslips/voucher">) {
  const user = await requireNavAccess("/payslips");
  if (user.role === "TEACHER") notFound();

  const params = await searchParams;
  const asked = toStr(params.month);
  const now = colomboNow();
  const [y, m] =
    asked && /^\d{4}-\d{2}$/.test(asked)
      ? asked.split("-").map(Number)
      : now.date.split("-").map(Number);

  const rawTeacher = toStr(params.teacherId);
  const teacherId = rawTeacher === undefined ? null : Number(rawTeacher);
  if (teacherId !== null && (!Number.isInteger(teacherId) || teacherId <= 0)) notFound();

  const teachers = await db.teacher.findMany({
    where: teacherId !== null ? { id: teacherId } : {},
    select: { id: true, name: true, nic: true, phone: true },
    orderBy: { name: "asc" },
  });
  if (teachers.length === 0) notFound();

  const report = await buildPayslips({
    year: y,
    month: m,
    teacherIds: teachers.map((t) => t.id),
    includeInstitute: false,
    withBreakdown: true,
  });

  const monthLabel = `${MONTHS[m - 1]} ${y}`;
  const daysInMonth = new Date(Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 0)).getUTCDate();
  const range = `${friendlyDate(`${y}-${pad(m)}-01`)} → ${friendlyDate(`${y}-${pad(m)}-${pad(daysInMonth)}`)}`;
  const show = await getPayslipShow();

  // One sheet per teacher, in the report's order. A teacher with no collections
  // still gets a sheet when asked for by name (it says so), but the
  // all-teachers run only prints teachers who actually have one.
  const sheets = teachers
    .map((t) => ({ teacher: t, slip: report.slips.find((s) => s.teacherId === t.id) }))
    .filter((x) => x.slip !== undefined)
    .filter((x) => teacherId !== null || x.slip!.lines.length > 0 || x.slip!.advanceLines.length > 0 || (x.slip!.adjustmentLines?.length ?? 0) > 0);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <style>{`
        /* Who paid what in two columns: it repeats the table above and must not take half the page. */
        .payslip-paid { column-count: 2; column-gap: 24px; }
        .payslip-paid [data-breakdown-month] { break-inside: avoid; margin-bottom: 4px; }
        /* On a narrow screen the sheet keeps its A4 width and is shrunk to fit, so the preview is the paper. */
        @media screen and (max-width: 767px) { .payslip-sheet { width: 703px; zoom: 0.8; } }
        @media screen and (max-width: 560px) { .payslip-sheet { zoom: 0.6; } }
        @media screen and (max-width: 420px) { .payslip-sheet { zoom: 0.46; } }
        @media print {
          @page { size: A4 portrait; margin: 10mm; }
          /* globals.css hides everything but the receipt's #xenon-print while printing, which
             would leave this page blank: give the voucher back, and keep any receipt copy out. */
          body > *:not(#xenon-print) { display: revert !important; }
          #xenon-print { display: none !important; }
          body * { visibility: hidden !important; }
          #sheets, #sheets * { visibility: visible !important; }
          #sheets { position: absolute; left: 0; top: 0; width: 100%; }
          /* Each teacher's sheet stands alone on its own page. */
          .payslip-sheet { padding: 0 !important; }
          .break-after-page { break-after: page; }
          /* No screen frame on paper, and nothing that stops a page break. */
          .payslip-frame { border: 0 !important; overflow: visible !important; }
          /* Tighter on paper, so an ordinary month stays on one sheet. */
          .payslip-sheet td, .payslip-sheet th { padding-top: 2px !important; padding-bottom: 2px !important; }
          .payslip-sheet .mt-4 { margin-top: 8px !important; }
          .payslip-sheet .mt-5 { margin-top: 10px !important; }
          /* One line per advance and per adjustment note, beside a narrower totals column. */
          .payslip-bottom span.block { display: inline !important; margin-left: 6px; }
          .payslip-bottom > .w-72 { width: 15rem !important; }
          .payslip-sign { margin-top: 24px !important; }
          .payslip-sheet tr, .payslip-bottom, .payslip-sign { break-inside: avoid; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost">
          <Link href={`/payslips?month=${y}-${pad(m)}`}>← Back to payslips</Link>
        </Button>
        <div className="flex items-center gap-2">
          {teacherId !== null && (
            <Button asChild variant="outline">
              <Link href={`/payslips/voucher?month=${y}-${pad(m)}`}>All teachers</Link>
            </Button>
          )}
          <PrintButton />
        </div>
      </div>

      <p className="no-print text-muted-foreground text-sm">
        {sheets.length === 1 ? "1 payslip, A4." : `${sheets.length} payslips, A4. Each teacher starts on a new page.`}
        {user.role === "ADMIN" && (
          <>
            {" "}
            <Link href="/settings?open=payslip#payslip" className="text-primary font-medium underline underline-offset-2">
              Choose what to show
            </Link>
          </>
        )}
      </p>

      <div id="sheets" className="space-y-6">
        {sheets.map((x, i) => (
          <div key={x.teacher.id} className="payslip-frame overflow-x-auto rounded-xl border">
            <PayslipSheet
              slip={x.slip!}
              teacher={x.teacher}
              monthLabel={monthLabel}
              range={range}
              last={i === sheets.length - 1}
              show={show}
            />
          </div>
        ))}
        {sheets.length === 0 && (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm">
            No teacher has collections in {monthLabel}.
          </p>
        )}
      </div>
    </div>
  );
}
