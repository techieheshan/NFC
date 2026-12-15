/** The A4 print stylesheet of the report pages, as a string in a <style> tag. Hex colours only; nothing newer than Chrome 102 (tests scan it). */
import type { SheetGeometry } from "./geometry";

export const printCss = (g: SheetGeometry) => `
.sl-doc { font-family: var(--font-sans), var(--font-pd-sinhala), "Noto Sans Sinhala", system-ui, sans-serif; color: #1c1530; }
.sl-sheet {
  width: ${g.sheetW}px; height: ${g.sheetH}px; box-sizing: border-box; padding: ${g.padTop}px ${g.padSide}px;
  background: #ffffff; color: #1c1530; position: relative; overflow: hidden; flex: none;
  font-size: 11px; line-height: 1.35;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
.sl-sheet, .sl-sheet *, .sl-measure, .sl-measure * { box-sizing: border-box; border-color: #e6e0f3 !important; outline-color: #e6e0f3 !important; }
.sl-measure { position: absolute; left: -20000px; top: 0; width: ${g.measureW}px; visibility: hidden; font-size: 11px; line-height: 1.35; }
.sl-pages { display: flex; flex-direction: column; gap: 16px; align-items: flex-start; }
.sl-preview { max-width: 100%; overflow-x: auto; background: #e9e6f2; padding: 8px; border-radius: 12px; }
.sl-foot {
  position: absolute; left: ${g.padSide}px; right: ${g.padSide}px; bottom: 14px; display: flex; justify-content: space-between; gap: 16px;
  font-size: 9px; line-height: 12px; color: #6b6280;
}
/* On a phone the whole sheet is shrunk to fit the screen. Screen only: paper is always full size. A transform, not zoom:
   the sheet keeps its paper layout and is only drawn smaller, so the preview cannot wrap differently from the print. */
.sl-frame { flex: none; }
@media screen and (max-width: 620px) {
  .sl-frame { width: ${g.sheetW * g.zoomMid}px; height: ${g.sheetH * g.zoomMid}px; overflow: hidden; }
  .sl-sheet { transform: scale(${g.zoomMid}); transform-origin: top left; }
}
@media screen and (max-width: 480px) {
  .sl-pages { align-items: center; }
  .sl-frame { width: ${g.sheetW * g.zoomPhone}px; height: ${g.sheetH * g.zoomPhone}px; }
  .sl-sheet { transform: scale(${g.zoomPhone}); }
}

.sl-sec { margin: 0 0 10px; }
.sl-band {
  background: #6d28d9; background-image: linear-gradient(90deg, #5b21b6, #8133d6 60%, #a855f7);
  color: #ffffff; border-radius: 10px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px;
}
.sl-band h1 { margin: 0; font-size: 25px; letter-spacing: 0.3px; line-height: 1.2; }
.sl-band .sub { opacity: 0.92; font-size: 12px; margin-top: 3px; }
.sl-band .logo { font-weight: 800; letter-spacing: 3px; font-size: 13px; white-space: nowrap; }

.sl-kpis { display: flex; gap: 10px; }
.sl-kpi { flex: 1; border-radius: 10px; padding: 9px 12px; color: #ffffff; }
.sl-kpi span { display: block; font-size: 10px; opacity: 0.92; text-transform: uppercase; letter-spacing: 0.8px; }
.sl-kpi b { font-size: 22px; }
.k1 { background: #6d28d9; } .k2 { background: #15803d; } .k3 { background: #b45309; } .k4 { background: #475569; }

.sl-meta { color: #6b6280; font-size: 10px; margin: 0 2px; }
.sl-note { margin: 0 2px 4px; font-size: 12px; }
.red { color: #b91c1c; font-weight: 800; }
.sl-h3 { color: #5b21b6; font-size: 13px; margin: 4px 0 5px; font-weight: 700; }
.sl-cont { color: #5b21b6; font-size: 11px; height: 16px; line-height: 16px; margin: 0 0 4px; font-weight: 700; overflow: hidden; white-space: nowrap; }

.sl-course {
  display: flex; justify-content: space-between; align-items: center; gap: 12px; background: #f5f3ff;
  border-left: 5px solid #8133d6 !important; border-radius: 8px; padding: 6px 12px; margin: 4px 0 4px;
}
.sl-course h2 { margin: 0; font-size: 14px; line-height: 1.25; color: #3b0f8c; }
.sl-course .who { font-size: 10px; color: #6b6280; }
.sl-course .tots { display: flex; gap: 10px; font-size: 10px; color: #6b6280; white-space: nowrap; }
.sl-course .tots b { color: #1c1530; font-size: 12px; }

.sl-table { border-collapse: collapse; width: 100%; table-layout: fixed; }
.sl-table th {
  background: #ede9fe; color: #3b0f8c; text-align: left; font-size: 9.5px; padding: 5px 6px; border-bottom: 2px solid #a78bfa !important;
  text-transform: uppercase; letter-spacing: 0.4px;
}
.sl-table td { padding: 3px 6px; border-bottom: 1px solid #e6e0f3; vertical-align: top; overflow-wrap: anywhere; }
.sl-table .num { text-align: right; font-variant-numeric: tabular-nums; }
.sl-slot + .sl-slot { margin-top: 6px; }
.cn { font-weight: 800; color: #14101f; }
.sl-table th.num { text-align: right; padding-left: 2px; letter-spacing: 0; }
.sl-table tfoot td { background: #f5f3ff; font-weight: 800; border-top: 2px solid #8133d6 !important; }
.tt { font-weight: 800; color: #5b21b6; } .dim { color: #9a93ad; } .owe { color: #9a3412; font-weight: 800; }
.b0 td { background: #ffffff; } .b1 td { background: #faf7ff; }
.n { color: #9a93ad; } .nm { font-weight: 600; } .card { font-family: "SF Mono", Consolas, monospace; font-size: 10.5px; }
.chip { display: inline-block; border-radius: 10px; padding: 0 8px; font-size: 9.5px; font-weight: 700; white-space: nowrap; }
.c-paid { background: #dcfce7; color: #166534; } .c-notpaid { background: #ffedd5; color: #9a3412; } .c-free { background: #e2e8f0; color: #475569; }
.bar { display: flex; height: 8px; margin-top: 3px; border-radius: 6px; overflow: hidden; background: #ede9fe; }
.bar i { display: block; height: 100%; } .bp { background: #15803d; } .bn { background: #e8851c; } .bf { background: #94a3b8; }
.sl-empty { border: 2px dashed #c4b5fd !important; border-radius: 10px; padding: 40px; text-align: center; color: #6b6280; font-size: 14px; background: #faf7ff; }

@media print {
  @page { size: A4 ${g.orientation}; margin: 0; }
  /* globals.css hides everything but the receipt's #xenon-print while printing (the 58 mm rule): give the page back,
     and keep any receipt copy out. The same pattern as Payment details and the Daily Summary document. */
  body > *:not(#xenon-print) { display: revert !important; }
  #xenon-print { display: none !important; }
  body * { visibility: hidden !important; }
  .sl-pages, .sl-pages * { visibility: visible !important; }
  .sl-measure, .sl-measure * { display: none !important; }
  .sl-preview { position: absolute; left: 0; top: 0; max-width: none; overflow: visible; background: none; padding: 0; border-radius: 0; }
  .sl-pages { display: block; }
  /* mm, not px: ${g.sheetH} px is a hair over the page and would push an empty page after every sheet */
  .sl-frame { width: auto; height: auto; overflow: visible; break-after: page; page-break-after: always; }
  .sl-frame:last-child { break-after: auto; page-break-after: auto; }
  .sl-sheet { width: ${g.widthMm}mm; height: ${g.heightMm}mm; transform: none; }
  .no-print { display: none !important; }
}
`;
