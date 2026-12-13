import "@/test-support/no-database";
import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";

import { paidLines } from "@/app/(app)/daily-summary/extra-lines";
import { buildCollectionBreakdown, type BreakdownPayment } from "@/lib/collection-breakdown";

const FULL = { code: "FULL", label: "Full", multiplier: 1 };
const row = (studentId: number, amountCents: number, billingMonth = 12): BreakdownPayment => ({
  courseId: 1, studentId, course: "History 11", billingYear: 2026, billingMonth, amountCents, tier: FULL, chargeMode: null, combo: null,
});
const old = { paidFull: 10, paidHalf: 0, paidQuarter: 0, free: 2 };

test("'Full 10' next to 13,200: ten students, eleven payments of 1,200 — the headline now says so", () => {
  const b = buildCollectionBreakdown([...Array.from({ length: 10 }, (_, i) => row(i + 1, 120000)), row(1, 120000, 11)]);
  const l = paidLines(old, b[0]);
  assert.equal(l.headline, "10 students paid · 11 payments");
  assert.equal(l.tiers, "By tier: Full 10 · 2 free");
  assert.equal(b[0].totalCents, 1_320_000);
});

test("singular wording, and a saved day (no breakdown) keeps the old line byte for byte", () => {
  assert.equal(paidLines(old, buildCollectionBreakdown([row(1, 100)])[0]).headline, "1 student paid · 1 payment");
  assert.deepEqual(paidLines({ paidFull: 3, paidHalf: 2, paidQuarter: 1, free: 4 }, undefined), { headline: "6 paid · Full 3 · Half 2 · 25% 1 · 4 free", tiers: null });
  assert.equal(paidLines({ paidFull: 3, paidHalf: 0, paidQuarter: 0, free: 0 }, undefined).headline, "3 paid · Full 3 · 25% 0 · 0 free");
});
