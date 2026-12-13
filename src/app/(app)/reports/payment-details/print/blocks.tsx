import type { ReactNode } from "react";

import { dayLong, dayShort, money, type DayStats, type PaymentDetails, type PaymentRec } from "@/lib/payment-details";
import type { Placement } from "@/lib/paginate";

/**
 * The blocks of the Payment details print, grouped in SEGMENTS: the cover is one segment and every day is its own, so
 * each day starts on a new sheet (as in the reference report). A table block renders the slice of rows the paginator
 * gave it, repeats its header on a continuation and carries its totals only on the last slice. Pure (no hooks), so the
 * tests render it with renderToStaticMarkup.
 */
export type PrintBlock = { id: string; table: boolean; render: (slice?: Placement) => ReactNode };
export type PrintMeta = { generatedText: string; generatedBy: string };

const TITLE = "Payment details report";

const tierChip = (r: PaymentRec) => {
  if (r.kind !== "CLASS") return <span className="chip c-dash">—</span>;
  const code = r.tcode.toUpperCase();
  const cls = code === "FULL" ? "c-full" : code === "HALF" ? "c-half" : code === "QUARTER" ? "c-quarter" : code === "FREE" ? "c-free" : "c-other";
  return (
    <>
      <span className={`chip ${cls}`}>{r.tier}</span>
      {r.mode === "HALF" && <> <span className="chip c-halfmonth">½ month</span></>}
      {r.mode === "NO_CHARGE" && <> <span className="chip c-nocharge">no charge</span></>}
    </>
  );
};

const forChip = (r: PaymentRec) =>
  r.kind === "ADMISSION" ? <span className="chip c-adm">Admission</span> : r.kind === "SMART_CARD" ? <span className="chip c-card">Smart card</span> : r.forWhat;

const slice = <T,>(list: readonly T[], s?: Placement) => (s?.rowStart === undefined ? list : list.slice(s.rowStart, s.rowEnd));
const isLast = (s?: Placement) => s?.last !== false;

/** Column widths add up to MEASURE_W (1058), so a row measured at that width cannot wrap more on paper. */
const ROW_COLS = [26, 70, 70, 112, 180, 214, 66, 116, 96, 108];
const SUM_COLS = [230, 80, 80, 120, 110, 110, 120, 98, 110];
export const COLUMN_SETS = { ROW_COLS, SUM_COLS };
const cols = (w: number[]) => <colgroup>{w.map((x, i) => <col key={i} style={{ width: x }} />)}</colgroup>;

const Tot = ({ label, v, cls }: { label: string; v: number; cls: string }) => (
  <div className={`tot ${cls}`}><span>{label}</span><b>{money(v)}</b></div>
);

export function coverBlocks(d: PaymentDetails, meta: PrintMeta): PrintBlock[] {
  const g = d.grand;
  return [
    {
      id: "band", table: false,
      render: () => (
        <div className="pd-sec">
          <div className="pd-band">
            <div><h1>{TITLE}</h1><div className="sub">All payments from {dayLong(d.from)} to {dayLong(d.to)}, day by day</div></div>
            <div className="logo">XENON INSTITUTE</div>
          </div>
        </div>
      ),
    },
    {
      id: "kpis", table: false,
      render: () => (
        <div className="pd-sec pd-kpis">
          <div className="pd-kpi k1"><span>Total collected</span><b>Rs. {money(g.total)}</b></div>
          <div className="pd-kpi k2"><span>Class fees</span><b>{money(g.cls)}</b></div>
          <div className="pd-kpi k3"><span>Admission</span><b>{money(g.adm)}</b></div>
          <div className="pd-kpi k4"><span>Smart card</span><b>{money(g.card)}</b></div>
          <div className="pd-kpi k5"><span>Payments / receipts</span><b>{g.rows} / {g.receipts}</b></div>
        </div>
      ),
    },
    {
      id: "summary", table: true,
      render: (s) => (
        <div className="pd-sec">
          {s?.continued ? <div className="pd-cont">Summary by day (continued)</div> : <div className="pd-h3">Summary by day</div>}
          <table className="pd-table pd-sum">
            {cols(SUM_COLS)}
            <thead data-part="thead">
              <tr><th>Day</th><th className="num">Payments</th><th className="num">Receipts</th><th className="num">Class fees</th><th className="num">Admission</th><th className="num">Smart card</th><th className="num">Total</th><th></th><th className="num">Cancelled (rows / Rs.)</th></tr>
            </thead>
            <tbody>
              {slice(d.days, s).map(({ d: day, st }) => (
                <tr key={day} data-row>
                  <td className="nw"><b>{dayLong(day)}</b></td>
                  <td className="num">{st.rows}</td><td className="num">{st.receipts}</td>
                  <td className="num">{money(st.cls)}</td><td className="num">{money(st.adm)}</td><td className="num">{money(st.card)}</td>
                  <td className="num tt">{money(st.total)}</td>
                  <td><div className="bar"><i style={{ width: `${Math.round((st.total / d.maxDay) * 100)}%` }} /></div></td>
                  <td className={`num ${st.canc ? "red" : "dim"}`}>{st.canc ? `${st.canc} / ${money(st.cancAmt)}` : "—"}</td>
                </tr>
              ))}
            </tbody>
            {isLast(s) && (
              <tfoot>
                <tr>
                  <td>Total</td><td className="num">{g.rows}</td><td className="num">{g.receipts}</td><td className="num">{money(g.cls)}</td>
                  <td className="num">{money(g.adm)}</td><td className="num">{money(g.card)}</td><td className="num">{money(g.total)}</td><td></td>
                  <td className="num">{g.canc ? `${g.canc} / ${money(g.cancAmt)}` : "—"}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      ),
    },
    {
      id: "tiers", table: false,
      render: () => (
        <div className="pd-sec pd-two">
          <div>
            <div className="pd-h3">Class fees by tier</div>
            <table className="pd-table">
              <thead><tr><th>Tier</th><th className="num">Payments</th><th className="num">Amount (Rs.)</th></tr></thead>
              <tbody>
                {d.tiers.length === 0 ? (
                  <tr><td colSpan={3} className="dim">none</td></tr>
                ) : (
                  d.tiers.map((t) => <tr key={t.label}><td>{t.label}</td><td className="num">{t.n}</td><td className="num">{money(t.c)}</td></tr>)
                )}
              </tbody>
            </table>
          </div>
          <div>
            <div className="pd-h3">How to read this report</div>
            <p className="pd-meta">
              Each day starts on its own page. Rows of one receipt share a shade. <b>Full / Half / 25%</b> is the student&apos;s fee
              tier; <b>½ month</b> and <b>no charge</b> mark a month that was recorded as half or free. Cancelled payments are shown in
              red and are <b>not</b> counted. Days are Colombo days. Receipt numbers are the ones printed on receipts (XN-…).
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "generated", table: false,
      render: () => <p className="pd-meta">Generated {meta.generatedText} (Colombo time) by {meta.generatedBy}. Read-only: nothing was changed.</p>,
    },
  ];
}

export function dayBlocks(day: string, list: PaymentRec[], st: DayStats): PrintBlock[] {
  // the receipt shading is decided over the WHOLE day, so a continuation sheet keeps the same shades
  const bands: number[] = [];
  let g = "";
  let band = 0;
  for (const r of list) {
    if (r.group !== g) {
      g = r.group;
      band ^= 1;
    }
    bands.push(band);
  }
  const head: PrintBlock = {
    id: `head-${day}`, table: false,
    render: () => (
      <div className="pd-sec pd-dayhead">
        <div><div className="kicker">PAYMENTS</div><h2>{dayLong(day)}</h2></div>
        <div className="tots">
          <Tot label="Total collected" v={st.total} cls="t-total" />
          <Tot label="Class fees" v={st.cls} cls="t-cls" />
          <Tot label="Admission" v={st.adm} cls="t-adm" />
          <Tot label="Smart card" v={st.card} cls="t-card" />
          <div className="tot t-n"><span>Payments / receipts</span><b>{st.rows} / {st.receipts}</b></div>
        </div>
      </div>
    ),
  };
  if (list.length === 0) {
    return [head, { id: `empty-${day}`, table: false, render: () => <div className="pd-sec pd-empty">No payments were recorded on this day.</div> }];
  }
  const start = (s?: Placement) => s?.rowStart ?? 0;
  return [
    head,
    {
      id: `rows-${day}`, table: true,
      render: (s) => (
        <div className="pd-sec">
          {s?.continued && <div className="pd-cont">{dayLong(day)} (continued)</div>}
          <table className="pd-table">
            {cols(ROW_COLS)}
            <thead data-part="thead">
              <tr><th>#</th><th>Date / time</th><th>Receipt</th><th>Card no</th><th>Student</th><th>Paid for</th><th>For month</th><th>Tier</th><th className="amt">Amount (Rs.)</th><th>Taken by</th></tr>
            </thead>
            <tbody>
              {slice(list, s).map((r, i) => {
                const n = start(s) + i;
                return (
                  <tr key={r.id} data-row className={`${bands[n] ? "b1" : "b0"}${r.cancelled ? " canc" : ""}`}>
                    <td className="n">{n + 1}</td>
                    <td className="nw">{dayShort(r.d)}<br /><span className="tm">{r.t}</span></td>
                    <td className="nw rc">{r.receipt}</td>
                    <td className="card">{r.card}</td>
                    <td className="nm">{r.student}</td>
                    <td>
                      {forChip(r)}
                      {r.cancelled && <> <span className="chip c-canc">CANCELLED</span>{r.cancelReason && <div className="why">{r.cancelReason}</div>}</>}
                    </td>
                    <td className="nw">{r.month}</td>
                    <td>{tierChip(r)}</td>
                    <td className="amt">{money(r.cents)}</td>
                    <td className="tb">{r.takenBy}</td>
                  </tr>
                );
              })}
            </tbody>
            {isLast(s) && (
              <tfoot>
                <tr><td colSpan={8} className="amt">Total for {dayShort(day)} (cancelled rows are not counted)</td><td className="amt">{money(st.total)}</td><td></td></tr>
              </tfoot>
            )}
          </table>
          {isLast(s) && st.canc > 0 && (
            <p className="pd-note red">{st.canc} cancelled payment row(s), {money(st.cancAmt)} in total, are shown in red and are NOT in the totals.</p>
          )}
        </div>
      ),
    },
  ];
}

/** Cover first, then one segment per day, in date order. */
export function makeSegments(d: PaymentDetails, meta: PrintMeta): PrintBlock[][] {
  return [coverBlocks(d, meta), ...d.days.map((x) => dayBlocks(x.d, x.list, x.st))];
}

export const footerText = (from: string, to: string) => `Xenon Institute · ${TITLE} · ${from} to ${to}`;
