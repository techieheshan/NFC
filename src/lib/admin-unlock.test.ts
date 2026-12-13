import assert from "node:assert/strict";
import { test } from "node:test";

import { canUnlock, parseUnlockNote, unlockNote } from "./admin-unlock";

test("the unlock note round-trips and nothing else parses as one", () => {
  assert.equal(parseUnlockNote(unlockNote("abc123")), "abc123");
  for (const other of [null, undefined, "", "ADMIN_UNLOCK by ", "rate limited", "admin_unlock by x"]) assert.equal(parseUnlockNote(other), null);
});

test("nobody unlocks their own account", () => {
  assert.equal(canUnlock("a", "a"), false);
  assert.equal(canUnlock("a", "b"), true);
});
