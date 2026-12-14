import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

describe("payment screen error message", () => {
  test("sits in the pinned bar, above the Take payment button, and only there", () => {
    const src = readFileSync("src/app/(app)/payment-new/student-screen.tsx", "utf8");
    const bar = src.indexOf('className="sticky bottom-0');
    const alert = src.indexOf('role="alert"');
    const button = src.indexOf("onClick={confirm}");
    assert.ok(bar > 0 && alert > bar && button > alert);
    assert.equal(src.split('role="alert"').length, 2);
  });
});
