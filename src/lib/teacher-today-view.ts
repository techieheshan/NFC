import { to12Hour } from "@/lib/colombo-time";

/** Pure text for the teacher's home screen (board "Dashboard, teacher"). No database, no clock. */

/** "Hello, Ms. Wickramasinghe" — the Teacher's own name when the login has one, else the username. */
export function greeting(name: string | null | undefined, username: string): string {
  const n = (name ?? "").trim();
  return `Hello, ${n !== "" ? n : username}`;
}

/** "Tuesday 17 November" from a Colombo YYYY-MM-DD (read as a plain calendar date, no time zone shift). */
export function dateLine(date: string): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return date;
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(d)
    .replace(",", "");
}

/** "Hall A · 38 students" — a class with no hall says so instead of leaving a gap. */
export function classLine(hallName: string | null, students: number): string {
  return `${hallName ?? "No hall yet"} · ${students} ${students === 1 ? "student" : "students"}`;
}

/** "14:00" → "2:00 PM". */
export function startText(startTime: string): string {
  return to12Hour(startTime);
}
