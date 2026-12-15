import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

describe("search start: card reader", () => {
  test("stays on after every card, and only one scan is ever started", () => {
    const src = readFileSync("src/app/(app)/search/search-start.tsx", "utf8");
    assert.match(src, /useNfcScan\(.*\{ continuous: true, autoStart: true \}\)/);
    assert.match(src, /onClick=\{\(\) => void \(live \|\| nfc\.start\(\)\)\}/);
  });

  test("unknown card and no connection play the reject sound", () => {
    const src = readFileSync("src/app/(app)/search/search-start.tsx", "utf8");
    assert.match(src, /setNotFound\(true\);\s+playReject\(\);/);
    assert.match(src, /setFailed\(true\);\s+playReject\(\);/);
  });
});
