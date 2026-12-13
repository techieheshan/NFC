/**
 * The A4 sheet of the report prints, in CSS px at 96 dpi: portrait 210 x 297 mm = 794 x 1123, landscape the other way.
 * Blocks are MEASURED at the printed content width, so a row measured there cannot wrap more on paper.
 */
import { A4_LONG_MM, A4_SHORT_MM, CONTENT_H, MEASURE_W, PAD_SIDE, PAD_TOP, SHEET_H, SHEET_W } from "../student-list/print/geometry";

export type SheetGeometry = {
  orientation: "portrait" | "landscape";
  sheetW: number;
  sheetH: number;
  padTop: number;
  padSide: number;
  measureW: number;
  contentH: number;
  widthMm: number;
  heightMm: number;
  /** Screen only: how far the sheet is shrunk so it fits a phone. */
  zoomMid: number;
  zoomPhone: number;
};

export const PORTRAIT: SheetGeometry = {
  orientation: "portrait", sheetW: SHEET_W, sheetH: SHEET_H, padTop: PAD_TOP, padSide: PAD_SIDE, measureW: MEASURE_W,
  contentH: CONTENT_H, widthMm: A4_SHORT_MM, heightMm: A4_LONG_MM, zoomMid: 0.55, zoomPhone: 0.39,
};

export const LANDSCAPE: SheetGeometry = {
  orientation: "landscape", sheetW: SHEET_H, sheetH: SHEET_W, padTop: PAD_TOP, padSide: PAD_SIDE, measureW: SHEET_H - 2 * PAD_SIDE,
  contentH: CONTENT_H - (SHEET_H - SHEET_W), widthMm: A4_LONG_MM, heightMm: A4_SHORT_MM, zoomMid: 0.45, zoomPhone: 0.27,
};
