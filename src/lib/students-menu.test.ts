import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { navFor, navItemByHref } from "@/config/nav";

test("Students is in no menu, but its address still guards the student profile for ADMIN and STAFF", () => {
  for (const role of ["ADMIN", "STAFF", "TEACHER"] as const) {
    for (const surface of ["desktop", "terminal"] as const) assert.ok(!navFor(role, surface).some((i) => i.key === "students"), `${role}/${surface}`);
  }
  assert.deepEqual(navItemByHref("/students")?.roles, ["ADMIN", "STAFF"]);
});

test("the old Students address opens Find a student, behind the same guard", () => {
  const src = readFileSync("src/app/(app)/students/page.tsx", "utf8");
  assert.match(src, /await requireNavAccess\("\/students"\);\s+redirect\(findHref\(\{\}\)\);/);
});
