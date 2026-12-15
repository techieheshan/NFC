import assert from "node:assert/strict";
import { test } from "node:test";

import { accentColor, DAY_COLORS, weekdayOf } from "./day-colors";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("seven different day colours, readable: dark ink on the wash and white on the solid (WCAG AA)", () => {
  const all = Object.values(DAY_COLORS);
  assert.equal(new Set(all.map((c) => c.solid)).size, 7);
  for (const [day, c] of Object.entries(DAY_COLORS)) {
    for (const h of [c.solid, c.tint, c.edge, c.ink]) assert.match(h, /^#[0-9A-F]{6}$/);
    assert.ok(ratio(c.ink, c.tint) >= 4.5, `${day} ink ${ratio(c.ink, c.tint).toFixed(2)}`);
    assert.ok(ratio("#FFFFFF", c.solid) >= 4.5, `${day} white ${ratio("#FFFFFF", c.solid).toFixed(2)}`);
  }
});

test("weekdayOf reads the calendar day; junk does not crash", () => {
  assert.equal(weekdayOf("2026-12-13"), "SUN");
  assert.equal(weekdayOf("2026-09-02"), "WED");
  assert.equal(weekdayOf("2028-02-29"), "TUE");
  assert.equal(weekdayOf("junk"), "MON");
});

test("accentColor is stable per id, wraps, and survives odd ids", () => {
  assert.deepEqual(accentColor(2), accentColor(9));
  assert.ok(accentColor(0) && accentColor(-1) && accentColor(3.7));
});
