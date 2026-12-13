/**
 * The fixed numbers of the PORTRAIT A4 sheet of the Student list print, in CSS px at 96 dpi. Portrait A4 is 210 x 297 mm
 * = 793.7 x 1122.5 px; blocks are MEASURED at the printed content width rounded down (793.7 - 2 x 32 = 729).
 */
export const SHEET_W = 794;
export const SHEET_H = 1123;
export const PAD_TOP = 28;
export const PAD_SIDE = 32;
export const A4_SHORT_MM = 210;
export const A4_LONG_MM = 297;
export const FOOTER_RESERVE = 40;
export const ROUNDING_SLACK = 4;
export const SAFETY_MARGIN = 16;
export const MEASURE_W = 729;
/** Height available to blocks on one sheet. */
export const CONTENT_H = SHEET_H - PAD_TOP - FOOTER_RESERVE - ROUNDING_SLACK - SAFETY_MARGIN;
