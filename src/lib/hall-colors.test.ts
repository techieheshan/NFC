import assert from "node:assert/strict";
import { test } from "node:test";

import { HALL_COLORS, hallColor } from "./hall-colors";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("every hall colour is plain hex and the palette has no repeats", () => {
  const all = HALL_COLORS.flatMap((c) => [c.solid, c.tint, c.edge, c.ink]);
  for (const h of all) assert.match(h, /^#[0-9A-F]{6}$/);
  assert.equal(new Set(HALL_COLORS.map((c) => c.solid)).size, HALL_COLORS.length);
});

test("dark ink reads on its wash (WCAG AA 4.5) for every colour", () => {
  for (const c of HALL_COLORS) assert.ok(ratio(c.ink, c.tint) >= 4.5, `${c.solid}: ${ratio(c.ink, c.tint).toFixed(2)}`);
});

test("hallColor is stable per id, wraps, and survives odd ids", () => {
  assert.deepEqual(hallColor(3), hallColor(3));
  assert.deepEqual(hallColor(3), hallColor(3 + HALL_COLORS.length));
  assert.ok(hallColor(0) && hallColor(-1) && hallColor(2.7));
});
