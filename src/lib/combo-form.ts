/**
 * What the Combine Payment screen SENDS, and what it tells staff before they save. Pure (no database, no React) so it can be tested.
 *
 * MONEY. The server pairs `courseId[i]` with `comboFee[i]` BY POSITION (`readItems` in combos/actions.ts), and `Number("")` is 0, so a
 * blank fee would be saved as a FREE course. Both are handled in ONE place: `buildComboFormData` appends each pair together and
 * returns null unless every fee is a plain non-negative amount. The screen has no other way to build the request.
 */

export type ComboDraft = {
  /** Present when editing. */
  id?: number;
  teacherId: number | null;
  name: string;
  items: { courseId: number; fee: string }[];
};

/** Digits with at most two decimals, up to 99,999,999.99. No sign, commas, spaces inside or exponent: what is typed is what is sent. */
const FEE = /^\d{1,8}(\.\d{1,2})?$/;

/** "1500.5" → 150050 (integer cents); null for anything that is not a plain amount, including "". */
export function feeCents(raw: string): number | null {
  const text = raw.trim();
  if (!FEE.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export const money = (cents: number) => (cents / 100).toFixed(2);

/** Why the draft cannot be saved yet, in staff words; null when it can. */
export function draftProblem(draft: ComboDraft): string | null {
  if (draft.items.length < 2) return "Add at least two courses.";
  if (new Set(draft.items.map((i) => i.courseId)).size !== draft.items.length) return "A course is listed twice.";
  if (draft.items.some((i) => feeCents(i.fee) === null)) return "Every course needs a combo fee (numbers only, up to 2 decimals).";
  if (draft.name.trim() === "") return "Give the combo a name.";
  if (draft.name.trim().length > 150) return "The name is too long.";
  if (draft.teacherId === null) return "Choose which teacher to list it under.";
  return null;
}

/** The exact request the server actions read, or null while the draft has a problem. */
export function buildComboFormData(draft: ComboDraft): FormData | null {
  if (draftProblem(draft) !== null) return null;
  const form = new FormData();
  if (draft.id !== undefined) form.set("id", String(draft.id));
  form.set("teacherId", String(draft.teacherId));
  form.set("name", draft.name);
  for (const item of draft.items) {
    form.append("courseId", String(item.courseId));
    form.append("comboFee", item.fee.trim());
  }
  return form;
}

export type OtherCombo = { id: number; name: string; active: boolean; items: { courseId: number }[] };

/**
 * How other ACTIVE combos interact with this set of courses, following `applicableCombos` (lib/combos.ts): more courses wins, then the
 * lower id, and a course is never priced by two combos. `shadowedBy` = an older combo with exactly the same courses, so this one is
 * never charged. `shares` = the others that overlap. A new combo (no id) is the newest.
 */
export function comboClashes(courseIds: number[], id: number | undefined, others: OtherCombo[]) {
  const mine = new Set(courseIds);
  const live = others.filter((o) => o.active && o.id !== id && o.items.some((i) => mine.has(i.courseId)));
  const same = (o: OtherCombo) => o.items.length === mine.size && o.items.every((i) => mine.has(i.courseId));
  const older = live.filter((o) => same(o) && (id === undefined || o.id < id)).sort((a, b) => a.id - b.id)[0];
  return { shadowedBy: older ? older.name : null, shares: live.filter((o) => o !== older).map((o) => o.name) };
}

export type Change = { courseId: number; kind: "added" | "removed" | "fee"; from?: string; to?: string };

/** What saving would change about an existing combo's courses and fees (compared in cents, so "1500" equals "1500.00"). */
export function feeChanges(before: { courseId: number; comboFee: string }[], after: { courseId: number; fee: string }[]): Change[] {
  const old = new Map(before.map((i) => [i.courseId, i.comboFee]));
  const now = new Set(after.map((i) => i.courseId));
  const changes: Change[] = [];
  for (const i of after) {
    const was = old.get(i.courseId);
    if (was === undefined) changes.push({ courseId: i.courseId, kind: "added", to: i.fee });
    else if (feeCents(was) !== feeCents(i.fee)) changes.push({ courseId: i.courseId, kind: "fee", from: was, to: i.fee });
  }
  for (const i of before) if (!now.has(i.courseId)) changes.push({ courseId: i.courseId, kind: "removed", from: i.comboFee });
  return changes;
}
