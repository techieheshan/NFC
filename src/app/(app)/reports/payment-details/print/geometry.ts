/**
 * The fixed numbers of the LANDSCAPE A4 sheet of the Payment details print, in CSS px at 96 dpi, in one place (the
 * stylesheet, the paginator call and the tests import them). Landscape A4 is 297 x 210 mm = 1122.5 x 793.7 px; the screen
 * sheet is drawn 1123 x 794 and the printed one in mm, so blocks are MEASURED at the printed content width rounded down
 * (1122.5 - 2 x 32 = 1058.5 -> 1058) and every table's columns add up to 1058: a row that fits when measured cannot
 * wrap one more line on paper.
 */
export const SHEET_W = 1123;
export const SHEET_H = 794;
export const PAD_TOP = 28;
export const PAD_SIDE = 32;
export const A4_LONG_MM = 297;
export const A4_SHORT_MM = 210;
export const FOOTER_RESERVE = 40;
export const ROUNDING_SLACK = 4;
export const SAFETY_MARGIN = 16;
export const MEASURE_W = 1058;
/** Height available to blocks on one sheet. */
export const CONTENT_H = SHEET_H - PAD_TOP - FOOTER_RESERVE - ROUNDING_SLACK - SAFETY_MARGIN;
