import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { CourseCardData, ViewMonth } from "@/lib/payment-view";

import { CourseCard, comboBoxPrice, type PickedMonth } from "./course-card";

/*
 * Round 4 B1 / build batch job 1: the "combo, if confirmed" box on the course card.
 *
 * It is DISPLAY ONLY (AGENTS rule 16): the number is the server's own `comboMonthly` string, the same
 * one the small "Combo … if confirmed" line prints, so these tests pin that the two can never differ,
 * and every case where the box must NOT show.
 */

const MONTH: ViewMonth = {
  year: 2026, month: 8, label: "Aug 2026", state: "unpaid", paidDay: null, paidMode: null, attended: 0, owed: true,
};

function course(over: Partial<CourseCardData> = {}): CourseCardData {
  return {
    courseId: 5, course: "Chem 2027 Theory", teacher: "Dulan Silva", tierCode: "FULL", tierLabel: "Full", free: false,
    monthly: "2000.00", comboMonthly: "1800.00", comboId: 1, halfMonthly: "1000.00", halfComboMonthly: "900.00",
    combo: { comboId: 1, state: "needs-confirmation", monthWord: "Nov", classCount: 2, zeroDayCourses: ["Chem 2027 Revision"], thisClassIsNew: false },
    cardMonth: MONTH, paidThisMonth: null, months: [MONTH],
    ...over,
  };
}

function html(c: CourseCardData, o: { picked?: PickedMonth[]; comboOn?: boolean; comboApplied?: boolean } = {}) {
  return renderToStaticMarkup(
    createElement(CourseCard, {
      course: c,
      picked: o.picked ?? [],
      comboOn: o.comboOn ?? true,
      comboApplied: o.comboApplied ?? false,
      notice: false,
      disabled: false,
      onToggle() {}, onOpenCalendar() {}, onSwitch() {}, onIgnore() {}, onCharge() {},
    }),
  );
}

const box = (h: string) => /data-testid="combo-box"[^>]*><span[^>]*>combo, if confirmed<\/span><span[^>]*>([^<]*)<\/span>/.exec(h)?.[1] ?? null;
const smallLine = (h: string) => /Combo ([\d.]+) if confirmed<\/p>/.exec(h)?.[1] ?? null;

describe("comboBoxPrice (pure)", () => {
  test("shown only while asking, with the server's combo price", () => {
    assert.equal(comboBoxPrice(course(), true, null), "1800");
    assert.equal(comboBoxPrice(course(), true, "FULL"), "1800");
  });
  test("hidden when the combo is not a question", () => {
    assert.equal(comboBoxPrice(course(), false, null), null);
  });
  test("hidden for No charge", () => {
    assert.equal(comboBoxPrice(course(), true, "NO_CHARGE"), null);
  });
  test("hidden when the combo price equals the normal price (plain string equality)", () => {
    assert.equal(comboBoxPrice(course({ comboMonthly: "2000.00" }), true, null), null);
  });
  test("hidden when there is no combo price", () => {
    assert.equal(comboBoxPrice(course({ comboMonthly: null }), true, null), null);
  });
  test("Half month shows the server's half-of-combo, never the full combo", () => {
    assert.equal(comboBoxPrice(course(), true, "HALF"), "900");
    assert.equal(comboBoxPrice(course({ halfComboMonthly: null }), true, "HALF"), null);
  });
});

describe("the rendered course card", () => {
  const picked: PickedMonth[] = [{ month: MONTH, mode: "FULL" }];

  test("combo not confirmed: the box equals the number in the small line, and the big price stays the normal one", () => {
    for (const p of [[], picked]) {
      const h = html(course(), { picked: p });
      assert.equal(box(h), "1800");
      assert.equal(smallLine(h), "1800");
      assert.match(h, /text-\[26px\][^>]*>2000</);
      assert.match(h, /combo 1800 if confirmed/);
    }
  });

  test("the box follows the server value, whatever it is", () => {
    for (const v of ["1350.00", "75.50", "1200.00"]) {
      const h = html(course({ comboMonthly: v }));
      assert.equal(box(h), smallLine(h));
    }
  });

  test("a different tier (Half tier: 1000 normal, 900 combo)", () => {
    const h = html(course({ monthly: "1000.00", comboMonthly: "900.00", tierLabel: "Half" }));
    assert.equal(box(h), "900");
  });

  test("Half month while asking: the box shows the half-of-combo", () => {
    const h = html(course(), { picked: [{ month: MONTH, mode: "HALF" }] });
    assert.equal(box(h), "900");
    assert.match(h, /text-\[26px\][^>]*>1000</); // the card's own half price is unchanged
  });

  test("No charge: no box", () => {
    assert.equal(box(html(course(), { picked: [{ month: MONTH, mode: "NO_CHARGE" }] })), null);
  });

  test("combo equals normal price: no box", () => {
    assert.equal(box(html(course({ comboMonthly: "2000.00" }))), null);
  });

  test("combo confirmed / applying: no box, and the existing display (combo big, normal struck) is unchanged", () => {
    const c = course({ combo: { ...course().combo!, state: "auto" } });
    const h = html(c, { picked, comboApplied: true });
    assert.equal(box(h), null);
    assert.match(h, /line-through[^>]*>2000</);
    assert.match(h, /text-\[26px\][^>]*>1800</);
  });

  test("switch off: no box", () => {
    assert.equal(box(html(course(), { comboOn: false })), null);
  });

  test("no combo on the course: no box", () => {
    assert.equal(box(html(course({ combo: null, comboMonthly: null, comboId: null }))), null);
  });

  test("a free-tier card and a settled card never show it", () => {
    assert.equal(box(html(course({ free: true }))), null);
    assert.equal(box(html(course({ cardMonth: null, paidThisMonth: { label: "Dec 2026", paidDay: 12, paidLabel: "12 Dec" } }))), null);
  });
});
