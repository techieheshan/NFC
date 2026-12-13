/**
 * Pure helpers for the My students screen (board "My students"). No database, no clock, no money rule: who is paid comes from
 * `courseMonthStates` (the one paid rule); this file only chooses, filters and words things.
 */
export type RosterShow = "all" | "notpaid" | "dropped";

/** A filter from the address: only the three known values count, junk means "all" (rule 23: validate once, use that value). */
export function parseShow(raw: string | undefined): RosterShow {
  return raw === "notpaid" || raw === "dropped" ? raw : "all";
}

/** Payment state is money information: the roster shows it to ADMIN and STAFF only. A TEACHER keeps the screen they had (no paid state). */
export function canSeePaid(role: "ADMIN" | "STAFF" | "TEACHER"): boolean {
  return role !== "TEACHER";
}

/** The class on screen: the asked-for one when it is on the offered list, else the first offered, else none. Never trusts the address. */
export function pickCourse<T extends { id: number }>(options: readonly T[], requested: number | undefined): T | null {
  return options.find((o) => o.id === requested) ?? options[0] ?? null;
}

/** "Find in this class": name or card number fragment, case-insensitive; empty matches everyone. */
export function matchesQuery(s: { name: string; cardNumber: string | null }, q: string | undefined): boolean {
  const needle = (q ?? "").trim().toLowerCase();
  if (needle === "") return true;
  return s.name.toLowerCase().includes(needle) || (s.cardNumber ?? "").toLowerCase().includes(needle);
}

export type PayState = "paid" | "notPaid" | "overdue" | "free";

/** Chip text + colours: always a word as well as a colour. Green paid, orange owes, blue free, grey dropped. */
export function statusChip(state: PayState | "dropped"): { text: string; className: string } {
  switch (state) {
    case "paid": return { text: "Paid", className: "bg-[#D6F2DF] text-[#0B4A24]" };
    case "notPaid": return { text: "Not yet", className: "bg-[#FFE9CF] text-[#6B3200]" };
    case "overdue": return { text: "Overdue", className: "bg-[#FFE9CF] text-[#6B3200] ring-1 ring-[#F59E0B]" };
    case "free": return { text: "Free", className: "bg-[#E3EEFB] text-[#1E4E9A]" };
    case "dropped": return { text: "Dropped", className: "bg-[#EFEAF9] text-[#3B2A6B]" };
  }
}

export type Counts = { students: number; paid: number; notYet: number; free: number };

/** Counts over ACTIVE students; every one lands in exactly one of paid / notYet / free, so the boxes add up. */
export function countStates(states: readonly PayState[]): Counts {
  const c: Counts = { students: states.length, paid: 0, notYet: 0, free: 0 };
  for (const s of states) {
    if (s === "paid") c.paid++;
    else if (s === "free") c.free++;
    else c.notYet++;
  }
  return c;
}

/** "Nov" for billing month 11 (a plain calendar month, no time zone shift). */
export function monthShort(month: number): string {
  return new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2000, month - 1, 1)));
}

/** "Amaya Silva" row meta: card number and school, whichever exist. */
export function rosterMeta(s: { cardNumber: string | null; school: string | null }): string {
  return [s.cardNumber, s.school].filter((x): x is string => !!x && x.trim() !== "").join(" · ");
}
