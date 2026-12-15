import "server-only";

import { breakdownMatching, type CourseBreakdown } from "@/lib/collection-breakdown";
import { collectionBreakdownFor } from "@/lib/daily-summary-extras";

import type { SavedDayView } from "./store";

/**
 * The price lines of a SAVED day. The frozen version does not store them, so they are read from the payments as they stood when its
 * figures were taken: the newest save or re-save (an edit of the cash book copies the older figures). A class whose lines do not add up
 * to the saved amount shows none.
 */
export async function savedDayBreakdown(saved: SavedDayView): Promise<CourseBreakdown[]> {
  const taken = [...saved.log].reverse().find((e) => e.kind !== "EDIT");
  if (!taken) return [];
  const breakdown = await collectionBreakdownFor(saved.date, saved.date, new Date(taken.savedAt));
  return breakdownMatching(breakdown, saved.snapshot.report.courses);
}
