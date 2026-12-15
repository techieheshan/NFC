import assert from "node:assert/strict";
import { test } from "node:test";

import { staffPeople, type LoginRecord } from "./staff-people";

const login = (id: string, role: string, o: Partial<LoginRecord> = {}): LoginRecord => ({ id, username: `u-${id}`, role, active: true, staff: null, ...o });

test("prepare = active ADMIN or STAFF login; check = active ADMIN login only (same as the Daily Summary)", () => {
  const out = staffPeople(
    [login("a", "ADMIN"), login("b", "STAFF"), login("c", "STAFF", { active: false }), login("e", "TEACHER")],
    [{ id: 4, name: "Di", phone: null, active: true }],
  );
  const by = Object.fromEntries(out.map((p) => [p.name, p]));
  assert.deepEqual([by["u-a"].canPrepare, by["u-a"].canCheck], [true, true]);
  assert.deepEqual([by["u-b"].canPrepare, by["u-b"].canCheck], [true, false]);
  assert.deepEqual([by["u-c"].canPrepare, by["u-c"].canCheck], [false, false]);
  assert.deepEqual([by.Di.canPrepare, by.Di.canCheck], [false, false]);
  assert.equal(by["u-e"], undefined, "a teacher login is not a staff person");
});

test("a login with no Staff record is still listed and still signs", () => {
  const [p] = staffPeople([login("a", "ADMIN")], []);
  assert.equal(p.name, "u-a");
  assert.equal(p.canCheck, true);
});

test("active people first, then by name; the stored name is untouched", () => {
  const out = staffPeople(
    [
      login("z", "STAFF", { staff: { name: "Zed", phone: null, active: false } }),
      login("s", "STAFF", { staff: { name: "සුනිල් (Office)", phone: null, active: true } }),
      login("m", "STAFF", { staff: { name: "Amy", phone: null, active: true } }),
    ],
    [],
  );
  assert.deepEqual(out.map((p) => p.name), ["Amy", "සුනිල් (Office)", "Zed"]);
});
