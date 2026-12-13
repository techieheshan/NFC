import assert from "node:assert/strict";
import { test } from "node:test";

import { canSeePaid, countStates, matchesQuery, monthShort, parseShow, pickCourse, rosterMeta, statusChip } from "./my-students-view";

test("a filter from the address: three known values, junk means all", () => {
  assert.equal(parseShow("notpaid"), "notpaid");
  assert.equal(parseShow("dropped"), "dropped");
  assert.equal(parseShow("all"), "all");
  for (const junk of [undefined, "", "NOTPAID", "drop", "1; drop table"]) assert.equal(parseShow(junk), "all");
});

test("paid state is for ADMIN and STAFF only", () => {
  assert.equal(canSeePaid("ADMIN"), true);
  assert.equal(canSeePaid("STAFF"), true);
  assert.equal(canSeePaid("TEACHER"), false);
});

test("the class on screen is always one the loader offered", () => {
  const opts = [{ id: 5 }, { id: 9 }];
  assert.equal(pickCourse(opts, 9)?.id, 9);
  assert.equal(pickCourse(opts, 77)?.id, 5, "a class that is not on the offered list falls back to the first");
  assert.equal(pickCourse(opts, undefined)?.id, 5);
  assert.equal(pickCourse([], 9), null);
});

test("find in this class: name or card number, any case, empty finds all", () => {
  const s = { name: "Amaya Silva", cardNumber: "0186-0001-2140" };
  assert.equal(matchesQuery(s, "amaya"), true);
  assert.equal(matchesQuery(s, "2140"), true);
  assert.equal(matchesQuery(s, "  "), true);
  assert.equal(matchesQuery(s, "kasun"), false);
  assert.equal(matchesQuery({ name: "X", cardNumber: null }, "0186"), false);
});

test("counts add up: every active student is in exactly one box", () => {
  const c = countStates(["paid", "paid", "notPaid", "overdue", "free"]);
  assert.deepEqual(c, { students: 5, paid: 2, notYet: 2, free: 1 });
  assert.equal(c.paid + c.notYet + c.free, c.students);
});

test("every chip carries a word, not only a colour", () => {
  for (const s of ["paid", "notPaid", "overdue", "free", "dropped"] as const) assert.ok(statusChip(s).text.length > 2);
  assert.equal(statusChip("notPaid").text, "Not yet");
});

test("month and meta text", () => {
  assert.equal(monthShort(11), "Nov");
  assert.equal(monthShort(1), "Jan");
  assert.equal(rosterMeta({ cardNumber: "A-1", school: "Kalutara Balika" }), "A-1 · Kalutara Balika");
  assert.equal(rosterMeta({ cardNumber: null, school: " " }), "");
});
