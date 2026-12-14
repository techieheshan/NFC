import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * Old Android Chrome counts the address bar and the keyboard's space in `vh`, so a pop-up
 * capped at e.g. 90vh is taller than what is visible and its title goes off the top, out of
 * reach. A pop-up is capped by its own fixed box instead: `max-h-full` or a percentage.
 */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

test("no pop-up panel is capped by screen height", () => {
  const bad = sources("src").filter((file) =>
    readFileSync(file, "utf8").split("\n").some((line) => /DialogContent|SheetContent|role="dialog"/.test(line) && /max-h-\[\d+[sld]?vh\]/.test(line)),
  );
  assert.deepEqual(bad, []);
});
