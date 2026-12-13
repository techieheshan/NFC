import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (...p: string[]) => readFileSync(path.join(process.cwd(), "src", ...p), "utf8");

/* Sign out must work on every screen, for every role, online or offline, with stored marks unreadable (release candidate, part C3). */

test("the guard asks the never-failing question, and the form still posts the server action (works before hydration)", () => {
  const src = read("components", "shell", "sign-out-guard.tsx");
  assert.match(src, /unsentBeforeSignOut\(idbOutboxStore, syncMarks/);
  assert.ok(!/unsentAfterTrying/.test(src), "the raw check, which can leave sign out waiting, is not used here");
  assert.match(src, /<form\s+ref=\{form\}\s+action=\{action\}/);
});

test("the one Sign out button is in the shell for every role (no role test around it) and is at least 44 px", () => {
  const shell = read("components", "shell", "app-shell.tsx");
  const i = shell.indexOf("<SignOutButton />");
  assert.ok(i > 0);
  const before = shell.slice(Math.max(0, i - 300), i);
  assert.ok(!/role\s*[=!]==|isAdmin|isStaff|TEACHER/.test(before), "no role check wraps the Sign out button");
  assert.match(read("components", "shell", "sign-out-button.tsx"), /min-h-11 min-w-11/);
});

test("the sign-out action itself never reads the offline outbox or any database", () => {
  const src = read("components", "shell", "sign-out-button.tsx");
  assert.ok(!/db\.|prisma|indexedDB|idbOutboxStore/.test(src));
});
