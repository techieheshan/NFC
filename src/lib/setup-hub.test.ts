import assert from "node:assert/strict";
import { test } from "node:test";

import { navFor } from "@/config/nav";

import { setupRowsFor } from "./setup-hub";

const hrefs = (role: Parameters<typeof setupRowsFor>[0]) => setupRowsFor(role, 14).map((r) => r.href);

test("the hub offers a screen only when the role's own menu offers it", () => {
  for (const role of ["ADMIN", "STAFF", "TEACHER"] as const) {
    const menu = new Set(navFor(role, "desktop").map((i) => i.href));
    for (const h of hrefs(role)) {
      const guard = h === "/extra-payments/items" ? "/extra-payments" : h === "/other-incomes/categories" ? "/other-incomes" : h === "/expenses?tab=staff" ? "/expenses" : h;
      assert.ok(menu.has(guard), `${role} sees ${h} on the hub but not in the menu`);
    }
  }
});

test("a teacher gets no rows; staff get no Staff people; admin gets it with an Admin mark", () => {
  assert.deepEqual(hrefs("TEACHER"), []);
  assert.equal(hrefs("STAFF").includes("/staff"), false);
  const adm = setupRowsFor("ADMIN", 14).find((r) => r.href === "/staff");
  assert.ok(adm && adm.adminOnly);
  assert.equal(setupRowsFor("STAFF", 14).some((r) => r.adminOnly), false);
});

test("the teachers row carries the count, and no count means plain text", () => {
  assert.match(setupRowsFor("ADMIN", 14).find((r) => r.key === "teachers")!.blurb, /^14 active · logins are made/);
  assert.equal(setupRowsFor("ADMIN", null).find((r) => r.key === "teachers")!.blurb, "Logins are made together with the teacher");
});
