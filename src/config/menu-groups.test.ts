import assert from "node:assert/strict";
import { test } from "node:test";

import type { UserRole } from "@prisma/client";

import { NAV_ITEMS, navFor, navSectionsFor } from "./nav";
import { menuSectionsFor } from "./menu-groups";

const ROLES: UserRole[] = ["ADMIN", "STAFF", "TEACHER"];
const flat = (sections: { items: { key: string }[] }[]) => sections.flatMap((s) => s.items.map((i) => i.key));

test("grouping changes NOTHING about who sees what: for every role the grouped menu holds exactly the items the old menu held", () => {
  for (const role of ROLES) {
    const grouped = flat(menuSectionsFor(role));
    const old = flat(navSectionsFor(role));
    assert.deepEqual([...grouped].sort(), [...old].sort(), `${role}: same items as before`);
    assert.equal(new Set(grouped).size, grouped.length, `${role}: no item twice`);
    assert.deepEqual([...grouped].sort(), navFor(role, "desktop").map((i) => i.key).sort(), `${role}: exactly navFor(role, 'desktop')`);
  }
});

test("every item keeps its own address, label and roles (the grouped list is the nav config's items, not copies edited here)", () => {
  for (const role of ROLES) {
    const byKey = new Map(navFor(role, "desktop").map((i) => [i.key, i]));
    for (const s of menuSectionsFor(role)) for (const i of s.items) {
      const src = byKey.get(i.key)!;
      assert.deepEqual([i.href, i.label, i.roles], [src.href, src.label, src.roles], `${role}/${i.key}`);
      assert.ok(i.roles.includes(role), `${role} is allowed ${i.key} by nav.ts`);
    }
  }
});

test("an admin-only item never reaches STAFF or TEACHER, in any group", () => {
  for (const role of ["STAFF", "TEACHER"] as const) {
    for (const key of flat(menuSectionsFor(role))) {
      const item = NAV_ITEMS.find((i) => i.key === key)!;
      assert.ok(!(item.roles.length === 1 && item.roles[0] === "ADMIN"), `${role} must not see ${key}`);
    }
  }
});

test("the four groups, in order, with the items in the menu's own order; empty groups have no heading", () => {
  const admin = menuSectionsFor("ADMIN");
  assert.deepEqual(admin.map((s) => s.heading), [null, "Counter", "The day", "Money", "People & setup"]);
  assert.deepEqual(admin[1].items.map((i) => i.key), ["attendance", "payment", "registration", "search"]);
  assert.deepEqual(admin[2].items.map((i) => i.key), ["daily-attendance", "daily-summary", "schedules", "hall-allocation"]);
  const people = admin[4].items.map((i) => i.key);
  for (const k of ["user-roles", "settings", "subjects", "my-students"]) assert.ok(people.includes(k), k);
  const teacher = menuSectionsFor("TEACHER");
  assert.ok(!teacher.some((s) => s.heading === "Counter"), "a teacher has no counter group (no empty heading)");
});
