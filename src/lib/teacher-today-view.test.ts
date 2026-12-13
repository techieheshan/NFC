import assert from "node:assert/strict";
import { test } from "node:test";

import { classLine, dateLine, greeting, startText } from "./teacher-today-view";

test("greeting uses the teacher's name, else the username", () => {
  assert.equal(greeting("Ms. Wickramasinghe", "t1"), "Hello, Ms. Wickramasinghe");
  assert.equal(greeting("  ", "t1"), "Hello, t1");
  assert.equal(greeting(null, "t1"), "Hello, t1");
});

test("the date line is the Colombo calendar day, weekday first, no comma", () => {
  assert.equal(dateLine("2026-11-17"), "Tuesday 17 November");
  assert.equal(dateLine("2026-12-13"), "Sunday 13 December");
  assert.equal(dateLine("garbage"), "garbage");
});

test("class line: hall and a correct plural; no hall says so", () => {
  assert.equal(classLine("Hall A", 38), "Hall A · 38 students");
  assert.equal(classLine("Hall A", 1), "Hall A · 1 student");
  assert.equal(classLine(null, 0), "No hall yet · 0 students");
});

test("start time reads in 12-hour form", () => {
  assert.equal(startText("14:00"), "2:00 PM");
  assert.equal(startText("09:30"), "9:30 AM");
});
