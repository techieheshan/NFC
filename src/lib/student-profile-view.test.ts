import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { firstAndRest, groupThousands, paymentMeta, paymentWhat, scheduleText, sinceText, TILE_CLASS, tileFor } from "./student-profile-view";

/* The new Student profile only dresses numbers that existing functions already computed. These pin the words and tiles. */

describe("schedule text", () => {
  test("one day: 'Every Tuesday 2:00 PM–4:00 PM · Hall B'", () => {
    assert.equal(scheduleText([{ dayOfWeek: "TUE", startTime: "14:00", endTime: "16:00", hall: "Hall B" }]), "Every Tuesday 2:00 PM–4:00 PM · Hall B");
  });
  test("days at the same time and hall share one phrase, in week order", () => {
    assert.equal(
      scheduleText([
        { dayOfWeek: "THU", startTime: "14:00", endTime: "16:00", hall: null },
        { dayOfWeek: "MON", startTime: "14:00", endTime: "16:00", hall: null },
      ]),
      "Every Mon, Thu 2:00 PM–4:00 PM",
    );
  });
  test("different times give one phrase each; no schedule gives null (nothing is invented)", () => {
    const t = scheduleText([
      { dayOfWeek: "SAT", startTime: "08:00", endTime: "10:00", hall: "A" },
      { dayOfWeek: "TUE", startTime: "14:00", endTime: "16:00", hall: "B" },
    ]);
    assert.equal(t, "Every Tuesday 2:00 PM–4:00 PM · B; Every Saturday 8:00 AM–10:00 AM · A");
    assert.equal(scheduleText([]), null);
  });
});

describe("month tiles carry a word as well as a colour", () => {
  test("paid, half month, owes, free, before enrolment", () => {
    assert.deepEqual(tileFor("paid", false), { kind: "paid", word: "Paid" });
    assert.deepEqual(tileFor("paid", true), { kind: "half", word: "½" });
    assert.deepEqual(tileFor("owed", false), { kind: "owes", word: "Owes" });
    assert.deepEqual(tileFor("free", false), { kind: "free", word: "Free" });
    assert.deepEqual(tileFor("before", false), { kind: "before", word: "—" });
  });
  test("a Half flag never turns an owed or earlier month into a paid one", () => {
    assert.equal(tileFor("owed", true).kind, "owes");
    assert.equal(tileFor("before", true).kind, "before");
  });
  test("one colour set: owes is orange, nothing on the profile uses red", () => {
    assert.match(TILE_CLASS.owes, /orange/);
    for (const c of Object.values(TILE_CLASS)) assert.ok(!/red/.test(c), c);
  });
});

describe("payment lines", () => {
  test("what the payment was for", () => {
    assert.equal(paymentWhat({ kind: "ADMISSION", course: null, billing: null }), "Admission");
    assert.equal(paymentWhat({ kind: "SMART_CARD", course: null, billing: null }), "Smart card");
    assert.equal(paymentWhat({ kind: "CLASS", course: "ICT · Theory", billing: "Sep 2026" }), "ICT · Theory · Sep 2026");
  });
  test("meta line: date, how it was charged, who took it, cancellation", () => {
    assert.equal(paymentMeta({ date: "17 Nov 2026", tier: "Half", mode: undefined, by: "Sadun", cancelled: false, cancelReason: null }), "17 Nov 2026 · Half · by Sadun");
    assert.equal(paymentMeta({ date: "17 Nov 2026", tier: "Full", mode: "HALF", by: null, cancelled: false, cancelReason: null }), "17 Nov 2026 · Half month");
    assert.equal(paymentMeta({ date: "2 Sep 2026", tier: "Full", mode: "NO_CHARGE", by: "A", cancelled: false, cancelReason: null }), "2 Sep 2026 · No charge · by A");
    assert.equal(paymentMeta({ date: "2 Sep 2026", tier: "Full", mode: undefined, by: "Sadun", cancelled: true, cancelReason: "typed twice" }), "2 Sep 2026 · Full · by Sadun · cancelled: typed twice");
  });
  test("first rows and the rest", () => {
    assert.deepEqual(firstAndRest([1, 2, 3, 4, 5, 6, 7], 5), { head: [1, 2, 3, 4, 5], rest: [6, 7] });
    assert.deepEqual(firstAndRest([1], 5), { head: [1], rest: [] });
    assert.equal(sinceText(null), null);
    assert.equal(sinceText("2 Jun 2026"), "Since 2 Jun 2026");
  });
});

describe("thousands separators are string work only", () => {
  test("2500.00 reads 2,500.00; small, large, negative and odd inputs are safe", () => {
    assert.equal(groupThousands("2500.00"), "2,500.00");
    assert.equal(groupThousands("650.00"), "650.00");
    assert.equal(groupThousands("1234567.50"), "1,234,567.50");
    assert.equal(groupThousands("0.00"), "0.00");
    assert.equal(groupThousands("-1500.00"), "-1,500.00");
    assert.equal(groupThousands("n/a"), "n/a");
  });
  test("it never changes a digit: removing the commas gives the input back", () => {
    for (const v of ["12.00", "999.99", "1000.00", "98765432.10"]) assert.equal(groupThousands(v).replace(/,/g, ""), v);
  });
});

describe("the profile page adds no money maths and keeps its guards", () => {
  const page = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "students", "[id]", "page.tsx"), "utf8");
  test("the same nav guard as before (TEACHER stays out) and the same two loaders", () => {
    assert.match(page, /requireNavAccess\("\/students"\)/);
    assert.match(page, /loadStudentProfile\(id\)/);
    assert.match(page, /loadProfileExtras\(id\)/);
  });
  test("no arithmetic on amounts: no Number(), parseFloat, Decimal, toFixed in the page", () => {
    assert.ok(!/Number\(|parseFloat|Decimal|toFixed|\* 0\.5/.test(page.replace(/Number\(\(await params\)\.id\)/, "")));
  });
  test("Take payment is a link into the existing payment screen, Edit into Registration; the admin-only fee tier button is kept", () => {
    assert.match(page, /href=\{`\/payment-new\/\$\{student\.id\}`\}/);
    assert.match(page, /href=\{`\/registration\?studentId=\$\{student\.id\}`\}/);
    assert.match(page, /user\.role === "ADMIN"/);
    assert.match(page, /Only an admin can change the fee tier/);
  });
  test("expanders are plain <details> (no client script, works on Chrome 102)", () => {
    assert.ok(!/"use client"/.test(page));
    assert.match(page, /<details/);
  });
});
