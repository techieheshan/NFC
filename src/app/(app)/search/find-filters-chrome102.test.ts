import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

/*
 * The Filters pull-up on Chrome 102 (release candidate, part C4). `:has()` is Chrome 105+, so the purple border / tint on the chosen
 * option (`has-checked:`) is a NICE-TO-HAVE that an old Chrome silently ignores. What must work on every Chrome is the radio itself:
 * it is a native, visible, 20 px radio (size-5) that is never hidden or restyled with `appearance-none`, so the dot shows on Chrome 102.
 */

const src = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "search", "find-filters.tsx"), "utf8");

test("the status radios are native and visible (the dot shows on any Chrome)", () => {
  const radios = src.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
  assert.ok(radios.length >= 1);
  for (const r of radios) {
    assert.ok(!/appearance-none|sr-only|hidden|opacity-0|invisible/.test(r), r);
    assert.match(r, /size-5/);
  }
});

test("the only newer-Chrome CSS in the pull-up is the has-checked highlight, and every option row is at least 48 px", () => {
  assert.ok(!/dvh|svh|lvh|container|@container|\btranslate-|\bscale-|\brotate-/.test(src.replace(/has-checked:[\w-]+/g, "")));
  assert.match(src, /min-h-12/);
});
