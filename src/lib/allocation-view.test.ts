import "@/test-support/no-database";
import "@/test-support/server-stubs";

import assert from "node:assert/strict";
import { test } from "node:test";

import type { AllocatedClass } from "@/lib/halls";
import { addDays, clashNotes, dayLabel } from "./allocation-view";

const cls = (key: string, hallId: number | null, startTime: string, endTime: string, course = key): AllocatedClass => ({
  key,
  kind: "SCHEDULE",
  id: Number(key.replace(/\D/g, "")) || 1,
  courseId: 1,
  course,
  teacher: "T",
  teacherId: 1,
  startTime,
  endTime,
  hall: hallId === null ? null : { id: hallId, name: `H${hallId}`, icon: "star" },
  defaultHall: null,
  overridden: false,
});

test("addDays moves by calendar day across month, year and leap-day edges, never by the clock", () => {
  assert.equal(addDays("2026-12-13", 1), "2026-12-14");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-02-28", 1), "2027-03-01");
  assert.equal(addDays("not a date", 1), "not a date");
  assert.equal(addDays("2026-02-31", 1), "2026-03-04", "an impossible day rolls the way a Date does, never crashes");
});

test("dayLabel names the weekday and day; junk comes back unchanged", () => {
  assert.equal(dayLabel("2026-12-13"), "Sunday 13 Dec");
  assert.equal(dayLabel("2027-01-01"), "Friday 1 Jan");
  assert.equal(dayLabel("junk"), "junk");
});

test("clashNotes: only a hall that is already in use at an OVERLAPPING time is flagged, and the class itself never clashes with itself", () => {
  const a = cls("S1", 1, "08:00", "10:00", "Physics");
  const b = cls("S2", 2, "09:00", "11:00", "Chemistry");
  const c = cls("S3", 1, "10:00", "12:00", "Maths"); // touches A's end exactly: no overlap
  const d = cls("S4", null, "08:30", "09:30", "ICT"); // in no hall yet
  const notes = clashNotes([a, b, c, d], [1, 2]);

  // moving ICT (08:30-09:30) into hall 1 meets Physics; into hall 2 meets Chemistry
  assert.equal(notes.S4[1], "Physics (08:00–10:00)");
  assert.equal(notes.S4[2], "Chemistry (09:00–11:00)");
  // Maths in hall 1 does not clash with Physics (10:00 end = 10:00 start)
  assert.equal(notes.S3?.[1], undefined);
  // Chemistry moving into hall 1 meets Physics (09-10 overlaps 08-10) and Maths? 10:00-12:00 touches 11:00? overlaps 09-11 yes
  assert.equal(notes.S2[1], "Physics (08:00–10:00), Maths (10:00–12:00)");
  // a class does not clash with itself in its own hall
  assert.equal(notes.S1?.[1], undefined);
});
