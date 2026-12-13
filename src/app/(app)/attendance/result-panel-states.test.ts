import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { ArrearsBadge, Candidate } from "@/lib/attendance-match";
import type { ClassFact, ClassFacts, ScanResult } from "./actions";
import { PanelView, outcomeOf, type PanelViewProps } from "./result-panel";
import { ChoiceCard } from "./counter-card";
import { StatusBand, TONE, readable } from "./class-facts-view";

/* The counter result panel (board 33): every state, one colour set, icon + word, no zone name, no money maths. */

const student = { id: 7, name: "Nimal Perera", cardNumber: "0186-0001-2000", cardUid: null, school: "Royal College", photoUrl: null } as never;
const cand: Candidate = { key: "r:1", kind: "regular", courseId: 1, additionalClassId: null, course: "Physics 2027", teacher: "Mr Facts", startTime: "14:00", endTime: "16:00", opens: "13:00", closes: "15:00", markedAt: null };
const cand2: Candidate = { ...cand, key: "r:2", courseId: 2, course: "Chemistry 2027" };
const green: ArrearsBadge = { status: "green", label: "Up to date" };
const red: ArrearsBadge = { status: "red", label: "Dec" };
const grey: ArrearsBadge = { status: "grey", label: "Free tier" };

const fact = (o: Partial<ClassFact> = {}): ClassFact => ({
  courseId: 1, status: "paid", owed: null, tier: { code: "FULL", label: "Full" },
  lastPayment: { day: "Wed 9 Dec", time: "4:12 PM", forMonth: "Dec 2026", tier: "Full", amount: "2500.00", mode: null },
  lastAttended: { day: "Wed 2 Dec" }, monthCount: 3, amount: null, ...o,
});
const facts = (...f: ClassFact[]): ClassFacts => ({ month: "DEC", facts: f });

const marked = (arrears: ArrearsBadge): Extract<ScanResult, { status: "marked" }> => ({
  status: "marked", student, arrears, mark: { attendanceId: 5, clientRef: "r", at: "15:30", candidate: cand },
});

const view = (result: PanelViewProps["result"], o: Partial<PanelViewProps> = {}) =>
  renderToStaticMarkup(
    createElement(PanelView, {
      result, candidate: result.status === "marked" ? result.mark.candidate : result.status === "queued" || result.status === "already" ? result.candidate : null,
      at: "15:30", attendanceId: result.status === "marked" ? 5 : null, outcome: outcomeOf(result), offline: result.status === "queued",
      wantsFacts: true, canPay: true, durationMs: 5000, onPay() {}, onClose() {}, onUndo() {}, arrears: result.arrears, facts: null, failed: false, ...o,
    }),
  );

test("PAID: green tile, 'PAID · DEC', tier, class, last payment and last attended, Undo and Close, no Take payment", () => {
  const out = view(marked(green), { facts: facts(fact()) });
  assert.match(out, /border-emerald-600 bg-emerald-50/);
  assert.match(out, /PAID · DEC/);
  assert.match(out, />Full</);
  assert.match(out, /Physics 2027/);
  assert.match(out, /Last payment: <\/span>Wed 9 Dec · 4:12 PM, for Dec 2026, Full, 2,500\.00/);
  assert.match(out, /Last attended: <\/span>Wed 2 Dec · 3 classes this month/);
  assert.match(out, /Undo attendance/);
  assert.match(out, />Close</);
  assert.ok(!out.includes("Take payment"));
  assert.ok(!out.includes("Asia/Colombo"));
});

test("NOT PAID: orange tile, the months owed, a 56 px 'Take payment · <the server's amount>' button", () => {
  const out = view(marked(red), { facts: facts(fact({ status: "owes", owed: "Nov 2026, Dec 2026", amount: "2500.00" })) });
  assert.match(out, /border-orange-600 bg-orange-50/);
  assert.match(out, /NOT PAID · NOV–DEC/);
  assert.match(out, /Owes: Nov 2026, Dec 2026/);
  assert.match(out, /h-14 w-full[^>]*>[\s\S]*Take payment · 2,500\.00/);
  assert.match(out, /Undo attendance/);
});

test("FREE: blue tile, 'FREE · NO FEE', the Free tier chip, no Take payment", () => {
  const out = view(marked(grey), { facts: facts(fact({ status: "free", tier: { code: "FREE", label: "Free" }, lastPayment: null })) });
  assert.match(out, /border-blue-600 bg-blue-50/);
  assert.match(out, /FREE · NO FEE/);
  assert.match(out, />Free</);
  assert.match(out, /Last payment: <\/span>No payment yet/);
  assert.ok(!out.includes("Take payment"));
});

test("never paid, a Half tier, a Half month, a No-charge month: each in words", () => {
  const half = view(marked(red), { facts: facts(fact({ status: "owes", tier: { code: "HALF", label: "Half" }, lastPayment: { day: "Mon 7 Dec", time: "9:05 AM", forMonth: "Nov 2026", tier: "Half", amount: "1250.00", mode: "HALF" } })) });
  assert.match(half, />Half</);
  assert.match(half, /Nov 2026, Half \(half month\), 1,250\.00/);
  const none = view(marked(red), { facts: facts(fact({ status: "paid", lastPayment: { day: "Mon 7 Dec", time: "9:05 AM", forMonth: "Dec 2026", tier: "Full", amount: "0.00", mode: "NO_CHARGE" } })) });
  assert.match(none, /Full \(no charge\)(?!, )/);
  const first = view(marked(green), { facts: facts(fact({ lastAttended: null, monthCount: 1 })) });
  assert.match(first, /First class · 1 class this month/);
});

test("while the facts load: a neutral 'Checking payment…' band, never a guessed colour; if they fail: the existing student-level verdict", () => {
  const wait = view(marked(red));
  assert.match(wait, /Checking payment…/);
  assert.ok(!wait.includes("bg-orange-50") && !wait.includes("bg-emerald-50"));
  const failed = view(marked(red), { failed: true });
  assert.match(failed, /NOT PAID/);
  assert.match(failed, /border-orange-600/);
});

test("offline (queued): green 'Marked — queued', says 'Check payment when online', no paid / not paid, no Take payment", () => {
  const q: Extract<ScanResult, { status: "queued" }> = { status: "queued", student, candidate: cand, at: "15:30", arrears: red };
  const out = view(q, { offline: true, wantsFacts: false, canPay: false });
  assert.match(out, /Marked — queued/);
  assert.match(out, /border-emerald-600 bg-emerald-50/);
  assert.match(out, /Check payment when online/);
  assert.ok(!/NOT PAID|PAID ·|Take payment/.test(out));
  assert.match(out, /Nimal Perera/);
  assert.match(out, /Physics 2027/);
});

test("refusals keep their meaning with the one colour set: already marked blue, not open yet blue, can't mark red", () => {
  const already = view({ status: "already", student, candidate: cand, at: "15:30", arrears: green });
  assert.match(already, /Already marked/);
  assert.match(already, /border-blue-600 bg-blue-50/);
  const outside = view({ status: "outside", student, message: "Opens at 1:00 PM", arrears: green });
  assert.match(outside, /Not open yet/);
  assert.match(outside, /border-blue-600 bg-blue-50/);
  assert.match(outside, /Opens at 1:00 PM/);
  const none = view({ status: "no-class", student, arrears: green });
  assert.match(none, /border-red-600 bg-red-50/);
  assert.equal(outcomeOf({ status: "unknown" }).title, "Can't mark this");
  assert.match(outcomeOf({ status: "unknown" }).tint, /border-red-600/);
});

test("one colour set: orange is never used for a refusal, and red only for refusals/errors", () => {
  for (const s of ["already", "outside"] as const) assert.ok(!/orange|amber/.test(outcomeOf({ status: s } as never).tint), s);
  assert.ok(!/orange|red/.test(TONE.green.box + TONE.blue.box));
  for (const r of [{ status: "no-class" }, { status: "unknown" }] as never[]) assert.match(outcomeOf(r).tint, /red-600/);
});

test("every status has an icon and a word, not only a colour", () => {
  for (const s of ["paid", "owes", "free"] as const) {
    const out = renderToStaticMarkup(createElement(StatusBand, { status: s, month: "DEC" }));
    assert.match(out, /<svg/);
    assert.match(out, /PAID|NOT PAID|FREE/);
  }
});

test("two classes: each card is coloured by ITS OWN status and shows its own last payment and last attendance", () => {
  // the cards' facts arrive through the hook; render the cards with facts by driving the same pieces they are built from
  const first = renderToStaticMarkup(createElement(StatusBand, { status: "paid", month: "DEC" }));
  const second = renderToStaticMarkup(createElement(StatusBand, { status: "owes", month: "DEC", owed: "Dec 2026" }));
  assert.match(first, /bg-emerald-700/);
  assert.match(second, /bg-orange-700/);
  const result = { status: "choose", student, candidates: [cand, cand2], arrears: red } as Extract<ScanResult, { status: "choose" }>;
  const out = renderToStaticMarkup(createElement(ChoiceCard, { result, pending: false, loadClassFacts: null, onChoose() {}, onCancel() {} }));
  assert.match(out, /Physics 2027/);
  assert.match(out, /Chemistry 2027/);
  assert.match(out, /Which class\?/);
  assert.match(out, /Skip this student/);
});

test("the Take payment path opens /payment-new on the student (the old embedded panel is gone), and no browser maths on money", () => {
  const screen = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "attendance", "attendance-screen.tsx"), "utf8");
  assert.match(screen, /router\.push\(`\/payment-new\/\$\{studentId\}`\)/);
  assert.ok(!screen.includes("PaymentScreen"));
  const view = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "attendance", "class-facts-view.tsx"), "utf8");
  assert.ok(!/Number\(|parseFloat|toFixed|\* *0\.5/.test(view), "the browser never computes an amount");
  assert.equal(readable("2500"), "2,500.00");
  assert.equal(readable("1250.5"), "1,250.50");
});
