import type { DayOfWeek } from "@prisma/client";

/**
 * A colour for each weekday on the timetable screens. Deliberately NOT the app's own colours (purple = the brand, green = paid,
 * orange = warn, blue = info, red = refused), so a day is never read as a status. The day's name is always written next to it.
 * Plain hex (Chrome 102 safe). Visual only: nothing is stored.
 */
export type DayColor = { solid: string; tint: string; edge: string; ink: string };

export const DAY_COLORS: Readonly<Record<DayOfWeek, DayColor>> = {
  MON: { solid: "#0F766E", tint: "#E7F1F0", edge: "#9FC8C5", ink: "#08413D" }, // teal
  TUE: { solid: "#BE185D", tint: "#F8E8EF", edge: "#E5A3BE", ink: "#690D33" }, // pink
  WED: { solid: "#A16207", tint: "#F6EFE6", edge: "#D9C09C", ink: "#593604" }, // mustard
  THU: { solid: "#475569", tint: "#EDEEF0", edge: "#B5BBC3", ink: "#272F3A" }, // slate
  FRI: { solid: "#4D7C0F", tint: "#EDF2E7", edge: "#B8CB9F", ink: "#2A4408" }, // olive
  SAT: { solid: "#7C4A33", tint: "#F2EDEB", edge: "#CBB7AD", ink: "#44291C" }, // cocoa
  SUN: { solid: "#A21CAF", tint: "#F6E8F7", edge: "#DAA4DF", ink: "#590F60" }, // magenta
};

const BY_UTC_DAY: readonly DayOfWeek[] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/** Weekday of a plain "YYYY-MM-DD" calendar date (no timezone can move it). Junk reads as Monday rather than crashing. */
export function weekdayOf(date: string): DayOfWeek {
  const t = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(t) ? "MON" : BY_UTC_DAY[new Date(t).getUTCDay()];
}

const SWATCHES = Object.values(DAY_COLORS);

/** The same non-primary swatches for telling other things apart (streams on the setup screen), chosen from the record's id. */
export function accentColor(id: number): DayColor {
  return SWATCHES[((Math.trunc(id) % SWATCHES.length) + SWATCHES.length) % SWATCHES.length];
}
