import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The counter's reject buzz on Payment: unknown card, refused payment, no connection.
const read = (name: string) => readFileSync(`src/app/(app)/payment-new/${name}`, "utf8");

describe("payment reject sound", () => {
  test("start screen: unknown card and no connection", () => {
    const src = read("start-screen.tsx");
    assert.match(src, /import \{ playReject \} from "\.\.\/attendance\/sounds";/);
    assert.match(src, /setNotFound\(true\);\s+playReject\(\);/);
    assert.match(src, /setFailed\(true\);\s+playReject\(\);/);
    assert.equal(src.split("playReject()").length - 1, 2);
  });

  test("student screen: refused payment and no connection, nowhere else", () => {
    const src = read("student-screen.tsx");
    assert.match(src, /import \{ playReject \} from "\.\.\/attendance\/sounds";/);
    assert.match(src, /setError\(res\.error\);\s+playReject\(\);/);
    assert.match(src, /charged twice\.",\s+\);\s+playReject\(\);/);
    assert.equal(src.split("playReject()").length - 1, 2);
  });

  test("start screen: the card reader stays on, and only one scan is ever started", () => {
    const src = read("start-screen.tsx");
    assert.match(src, /useNfcScan\(.*\{ continuous: true, autoStart: true \}\)/);
    assert.match(src, /onClick=\{\(\) => void \(live \|\| nfc\.start\(\)\)\}/);
  });
});
