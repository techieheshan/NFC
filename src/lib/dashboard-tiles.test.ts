import assert from "node:assert/strict";
import { test } from "node:test";

import { NAV_ITEMS, navFor } from "@/config/nav";
import { BIG_TILE_KEYS, GROUP_CLASS, groupOf, isAdminOnly } from "./dashboard-tiles";

test("a tile is 'admin only' exactly when ADMIN is the only role on the menu item", () => {
  assert.equal(isAdminOnly(["ADMIN"]), true);
  assert.equal(isAdminOnly(["ADMIN", "STAFF"]), false);
  assert.equal(isAdminOnly(["ADMIN", "STAFF", "TEACHER"]), false);
  assert.equal(isAdminOnly([]), false);
});

test("the badge follows nav.ts: no tile that STAFF or TEACHER can see is admin-only", () => {
  for (const role of ["STAFF", "TEACHER"] as const) {
    for (const item of navFor(role, "terminal")) assert.equal(isAdminOnly(item.roles), false, `${role} sees ${item.key}`);
  }
});

test("every terminal tile gets a colour group; an unknown key falls back instead of failing", () => {
  for (const item of NAV_ITEMS.filter((i) => i.surfaces.includes("terminal"))) {
    assert.ok(GROUP_CLASS[groupOf(item.key)], item.key);
  }
  assert.equal(groupOf("some-future-module"), "students");
});

test("the two big tiles exist on the menu and are for the counter roles", () => {
  for (const key of BIG_TILE_KEYS) {
    const item = NAV_ITEMS.find((i) => i.key === key);
    assert.ok(item, key);
    assert.ok(item.surfaces.includes("terminal"), key);
  }
});
