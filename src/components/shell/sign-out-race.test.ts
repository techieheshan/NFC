import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { MAX_SIGN_OUTS, SIGN_OUT_LANDING, switchedCount } from "./switch-user-rules";

const read = (...p: string[]) => readFileSync(path.join(process.cwd(), "src", ...p), "utf8");

/*
 * Sign out within about a second of a page opening used to leave the session alive: the page-data requests the screen starts when it opens
 * (menu prefetches) were answered AFTER the sign-out had deleted the cookie, and every request through the proxy renews the cookie, so they put
 * it back. The plain /login then sent the person straight back into the app. The Sign out button now lands where "Switch user" lands, and that
 * screen signs out again while a session is still there.
 */

test("Sign out lands on the settle address, and the sign-in screen reads it as the first sign-out of a switch", () => {
  const url = new URL(SIGN_OUT_LANDING, "http://x");
  assert.equal(url.pathname, "/login");
  assert.equal(switchedCount(url.searchParams.get("switched")), 1);
  assert.ok(1 < MAX_SIGN_OUTS, "there is room to sign out again");
});

test("the Sign out button's action redirects to that address and to no other", () => {
  const src = read("components", "shell", "sign-out-button.tsx");
  assert.match(src, /signOut\(\{ redirectTo: SIGN_OUT_LANDING \}\)/);
  assert.ok(!/redirectTo:\s*"\/login"/.test(src), "a plain /login would send a resurrected session straight back into the app");
});

test("the sign-in screen still signs out again when a session is there after a switch/sign-out, and never for a plain visit", () => {
  const src = read("app", "login", "page.tsx");
  assert.match(src, /const afterSwitch = switchedCount\(params\.switched\) !== null \|\| "pw" in params;/);
  assert.match(src, /if \(afterSwitch && n < MAX_SIGN_OUTS\)/);
  assert.match(src, /<SettleSignOut attempt=\{n\} active/);
});

test("the settle component signs out again after a moment, stops the quiet check on the first touch, and does not call a plain sign-out 'the previous person'", () => {
  const src = read("app", "login", "settle-sign-out.tsx");
  assert.match(src, /window\.setTimeout\(signOutAgain, 1500\)/);
  assert.match(src, /\["pointerdown", "touchstart", "keydown", "submit"\]/);
  assert.ok(!/Signing out the previous person/.test(src));
});

test("Switch user keeps its own address (the second and later sign-outs count up)", () => {
  const src = read("components", "shell", "switch-user-action.ts");
  assert.match(src, /\/login\?switched=\$\{n \+ 1\}/);
});
