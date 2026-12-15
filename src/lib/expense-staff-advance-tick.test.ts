import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

/*
 * A refused save once cleared the "staff advance" tick (React 19 resets a form given to `action`), and the next save then
 * recorded an ordinary expense. A staff advance now has its own form, which always sends the flag, and no expense form is
 * handed to `action`.
 */

const source = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "expenses", "expense-dialogs.tsx"), "utf8");

test("no expense form is handed to `action`, so a refused save wipes nothing", () => {
  assert.doesNotMatch(source, /<form action=/);
  assert.match(source, /startTransition\(\(\) => formAction\(data\)\)/);
});

test("the staff advance form always sends the flag; the Xenon expense form never does", () => {
  const xenon = source.slice(source.indexOf("export function XenonExpenseDialog("), source.indexOf("export function StaffAdvanceDialog("));
  const advance = source.slice(source.indexOf("export function StaffAdvanceDialog("), source.indexOf("export function EditExpenseDialog("));
  assert.doesNotMatch(xenon, /isStaffAdvance/);
  assert.match(advance, /<input type="hidden" name="isStaffAdvance" value="on" \/>/);
});
