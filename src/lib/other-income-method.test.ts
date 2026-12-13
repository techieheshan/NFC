import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

/*
 * A bank transfer was saved as CASH after a refused save: React 19 resets the form when its action resolves, which put the
 * Cash radio back underneath while the screen still showed Bank. What is sent must be the screen's own value, in a hidden
 * field (a reset leaves a hidden field alone), and the radios must not carry that name. Proven in a browser; pinned here.
 */

test("Add income sends the chosen method from a hidden field, never from a radio a form reset can flip", () => {
  const source = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "other-incomes", "income-screen.tsx"), "utf8");
  assert.match(source, /<input type="hidden" name="method" value=\{method\} \/>/);
  assert.doesNotMatch(source, /type="radio" name="method"/);
});
