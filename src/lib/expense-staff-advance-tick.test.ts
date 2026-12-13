import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

/*
 * A refused "Xenon expense" save cleared the "staff advance" tick: React 19 resets a form given to `action`, and the
 * tick box answers that reset by unticking itself. The next save then recorded an ordinary expense. The form is sent
 * from onSubmit instead, which React does not reset. Proven in a browser; pinned here.
 */

test("the Xenon expense form is not handed to `action`, so a refused save cannot clear the staff-advance tick", () => {
  const source = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "expenses", "expense-dialogs.tsx"), "utf8");
  const dialog = source.slice(source.indexOf("export function XenonExpenseDialog("), source.indexOf("ADMIN-only correction of a recorded expense"));
  assert.ok(dialog.includes('name="isStaffAdvance"'));
  assert.doesNotMatch(dialog, /<form action=/);
  assert.match(dialog, /startTransition\(\(\) => formAction\(data\)\)/);
});
