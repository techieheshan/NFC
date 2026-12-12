/** The Payment details print stylesheet, as a string in a <style> tag. Hex colours only; nothing newer than Chrome 102 (a test scans it). */
import { A4_LONG_MM, A4_SHORT_MM, MEASURE_W, PAD_SIDE, PAD_TOP, SHEET_H, SHEET_W } from "./geometry";

export const PRINT_CSS = `/*
 * Payment details, landscape A4, the layout of the one-off payments report (purple band, five tiles, summary by day,
 * then one page or more per day). Page numbers and the footer are drawn by the paginator, not by @page margin boxes,
 * which Chrome 102 does not support.
 */
.pd-doc { font-family: var(--font-sans), var(--font-pd-sinhala), "Noto Sans Sinhala", system-ui, sans-serif; color: #1c1530; }
.pd-sheet {
  width: ${SHEET_W}px; height: ${SHEET_H}px; box-sizing: border-box; padding: ${PAD_TOP}px ${PAD_SIDE}px;
  background: #ffffff; color: #1c1530; position: relative; overflow: hidden; flex: none;
  font-size: 10.5px; line-height: 1.35;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
.pd-sheet, .pd-sheet *, .pd-measure, .pd-measure * { box-sizing: border-box; border-color: #e6e0f3 !important; outline-color: #e6e0f3 !important; }
.pd-measure { position: absolute; left: -20000px; top: 0; width: ${MEASURE_W}px; visibility: hidden; font-size: 10.5px; line-height: 1.35; }
.pd-pages { display: flex; flex-direction: column; gap: 16px; align-items: flex-start; }
.pd-preview { max-width: 100%; overflow-x: auto; background: #e9e6f2; padding: 12px; border-radius: 12px; }
.pd-foot {
  position: absolute; left: ${PAD_SIDE}px; right: ${PAD_SIDE}px; bottom: 14px; display: flex; justify-content: space-between; gap: 16px;
  font-size: 8.5px; line-height: 12px; color: #6b6280;
}

.pd-sec { margin: 0 0 10px; }
.pd-band {
  background: #6d28d9; background-image: linear-gradient(90deg, #5b21b6, #8133d6 60%, #a855f7);
  color: #ffffff; border-radius: 10px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: flex-end;
}
.pd-band h1 { margin: 0; font-size: 25px; letter-spacing: 0.3px; line-height: 1.2; }
.pd-band .sub { opacity: 0.92; font-size: 12px; margin-top: 3px; }
.pd-band .logo { font-weight: 800; letter-spacing: 4px; font-size: 15px; }

.pd-kpis { display: flex; gap: 10px; }
.pd-kpi { flex: 1; border-radius: 10px; padding: 9px 12px; color: #ffffff; }
.pd-kpi span { display: block; font-size: 9.5px; opacity: 0.9; text-transform: uppercase; letter-spacing: 0.8px; }
.pd-kpi b { font-size: 19px; }
.k1 { background: #6d28d9; } .k2 { background: #0e7490; } .k3 { background: #15803d; } .k4 { background: #b45309; } .k5 { background: #475569; }

.pd-h3 { color: #5b21b6; font-size: 13px; margin: 4px 0 5px; font-weight: 700; }
.pd-cont { color: #5b21b6; font-size: 11px; height: 16px; line-height: 16px; margin: 0 0 4px; font-weight: 700; }
.pd-table { border-collapse: collapse; width: 100%; table-layout: fixed; }
.pd-table th {
  background: #ede9fe; color: #3b0f8c; text-align: left; font-size: 9.5px; padding: 5px 6px; border-bottom: 2px solid #a78bfa !important;
  text-transform: uppercase; letter-spacing: 0.4px;
}
.pd-table td { padding: 4px 6px; border-bottom: 1px solid #e6e0f3; vertical-align: top; overflow-wrap: anywhere; }
.pd-table .num, .pd-table .amt { text-align: right; font-variant-numeric: tabular-nums; }
.pd-table th.num, .pd-table th.amt { text-align: right; }
.pd-sum td { padding: 3px 6px; }
.pd-table tfoot td { background: #f5f3ff; font-weight: 800; border-top: 2px solid #8133d6 !important; font-size: 11px; }
.tt { font-weight: 800; color: #5b21b6; } .dim { color: #9a93ad; } .red { color: #b91c1c; font-weight: 700; }
.bar { background: #ede9fe; border-radius: 6px; height: 9px; width: 80px; overflow: hidden; }
.bar i { display: block; height: 100%; background: #8133d6; background-image: linear-gradient(90deg, #8133d6, #c084fc); }

.pd-two { display: flex; gap: 18px; align-items: flex-start; }
.pd-two > div { flex: 1; }
.pd-meta { color: #6b6280; font-size: 10px; margin: 4px 2px; }

.pd-dayhead {
  background: #6d28d9; background-image: linear-gradient(90deg, #5b21b6, #8133d6 65%, #a855f7);
  color: #ffffff; border-radius: 10px; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center;
}
.pd-dayhead h2 { margin: 0; font-size: 21px; line-height: 1.2; }
.kicker { font-size: 9px; letter-spacing: 3px; opacity: 0.85; }
.tots { display: flex; gap: 7px; }
.tot { background: #ffffff; color: #1c1530; border-radius: 8px; padding: 5px 10px; min-width: 92px; border-left: 5px solid #8133d6 !important; }
.tot span { display: block; font-size: 8.5px; color: #6b6280; text-transform: uppercase; letter-spacing: 0.5px; }
.tot b { font-size: 13px; }
.t-total { border-left-color: #7c3aed !important; } .t-cls { border-left-color: #0e7490 !important; } .t-adm { border-left-color: #16a34a !important; }
.t-card { border-left-color: #d97706 !important; } .t-n { border-left-color: #64748b !important; }

.b0 td { background: #ffffff; } .b1 td { background: #faf7ff; }
.n { color: #9a93ad; } .nw { white-space: nowrap; } .tm { color: #6b6280; font-size: 9px; }
.rc { font-weight: 700; color: #5b21b6; } .card { font-family: "SF Mono", Consolas, monospace; font-size: 10px; white-space: nowrap; }
.nm { font-weight: 600; } .tb { color: #4b4463; font-size: 9.5px; } .pd-table td.amt { font-weight: 700; white-space: nowrap; }
.chip { display: inline-block; border-radius: 10px; padding: 1px 8px; font-size: 9.5px; font-weight: 700; white-space: nowrap; }
.c-full { background: #ede9fe; color: #5b21b6; } .c-half { background: #fef3c7; color: #92400e; } .c-quarter { background: #ccfbf1; color: #0f766e; }
.c-free { background: #e2e8f0; color: #475569; } .c-other { background: #e0e7ff; color: #3730a3; }
.c-halfmonth { background: #ffedd5; color: #9a3412; } .c-nocharge { background: #e2e8f0; color: #334155; }
.c-adm { background: #dcfce7; color: #166534; } .c-card { background: #dbeafe; color: #1e40af; } .c-dash { color: #9a93ad; background: none; padding: 0; }
.c-canc { background: #dc2626; color: #ffffff; }
tr.canc td { background: #fef2f2; color: #7f1d1d; } tr.canc td.amt { text-decoration: line-through; }
.why { font-size: 9px; color: #991b1b; font-weight: 400; margin-top: 2px; }
.pd-empty { border: 2px dashed #c4b5fd !important; border-radius: 10px; padding: 40px; text-align: center; color: #6b6280; font-size: 14px; background: #faf7ff; }
.pd-note { margin: 6px 2px 0; font-size: 10px; }

@media print {
  @page { size: A4 landscape; margin: 0; }
  /* globals.css hides everything but the receipt's #xenon-print while printing (the 58 mm rule): give the page back,
     and keep any receipt copy out. The same pattern as the Daily Summary document and the payslip voucher. */
  body > *:not(#xenon-print) { display: revert !important; }
  #xenon-print { display: none !important; }
  body * { visibility: hidden !important; }
  .pd-pages, .pd-pages * { visibility: visible !important; }
  .pd-measure, .pd-measure * { display: none !important; }
  .pd-preview { position: absolute; left: 0; top: 0; max-width: none; overflow: visible; background: none; padding: 0; border-radius: 0; }
  .pd-pages { display: block; }
  /* mm, not px: ${SHEET_H} px is a hair over the page and would push an empty page after every sheet */
  .pd-sheet { width: ${A4_LONG_MM}mm; height: ${A4_SHORT_MM}mm; break-after: page; page-break-after: always; }
  .pd-sheet:last-child { break-after: auto; page-break-after: auto; }
  .no-print { display: none !important; }
}
`;
