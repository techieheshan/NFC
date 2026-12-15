import { dbSkip, openTestDatabase, seedWorld, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

/*
 * Subject icon (a nullable key column). The rules: only a key the picker offers is ever stored; an OLD client that sends no `icon` field never
 * changes the icon (phones keep the old cached app for days); an empty value clears it; ADMIN and STAFF may set it, a TEACHER may not (rule 29: a
 * server action is its own endpoint); Grades are untouched by the field.
 */
type A = typeof import("./actions");
let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let S: A;
let G: typeof import("@/app/(app)/admin/grades/actions");

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const none = { ok: false } as const;
const iconOf = async (label: string) => (await db.subject.findUniqueOrThrow({ where: { label }, select: { icon: true } })).icon;

describe("subject icon (database)", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    ({ db } = await import("@/lib/db"));
    S = await import("./actions");
    G = await import("@/app/(app)/admin/grades/actions");
    w = await seedWorld(db);
  });
  after(async () => {
    await db?.$disconnect();
    await handle?.drop();
  });

  test("create with an icon stores the key; create without the field (old client) stores null", async () => {
    setSession("ADMIN", w.admin.id);
    assert.equal((await S.createSubject(none, form({ label: "Icon-Chem", icon: "chemistry" }))).ok, true);
    assert.equal(await iconOf("Icon-Chem"), "chemistry");
    assert.equal((await S.createSubject(none, form({ label: "Icon-Old" }))).ok, true);
    assert.equal(await iconOf("Icon-Old"), null);
  });

  test("an update from an OLD client (no icon field) renames but leaves the icon alone", async () => {
    setSession("ADMIN", w.admin.id);
    const row = await db.subject.findUniqueOrThrow({ where: { label: "Icon-Chem" } });
    assert.equal((await S.updateSubject(none, form({ id: String(row.id), label: "Icon-Chem 2" }))).ok, true);
    assert.equal(await iconOf("Icon-Chem 2"), "chemistry");
  });

  test("changing and clearing: a new key replaces it, an empty value clears it to null", async () => {
    setSession("STAFF", w.staff.id);
    const row = await db.subject.findUniqueOrThrow({ where: { label: "Icon-Chem 2" } });
    assert.equal((await S.updateSubject(none, form({ id: String(row.id), label: "Icon-Chem 2", icon: "physics" }))).ok, true);
    assert.equal(await iconOf("Icon-Chem 2"), "physics");
    assert.equal((await S.updateSubject(none, form({ id: String(row.id), label: "Icon-Chem 2", icon: "" }))).ok, true);
    assert.equal(await iconOf("Icon-Chem 2"), null);
  });

  test("a key the picker does not offer is refused and nothing is written (create and update)", async () => {
    setSession("ADMIN", w.admin.id);
    const before = await db.subject.count();
    for (const bad of ["../../etc", "CHEMISTRY", "constructor", "<script>", "nope"]) {
      const r = await S.createSubject(none, form({ label: `Bad-${bad}`, icon: bad }));
      assert.equal(r.ok, false, bad);
    }
    assert.equal(await db.subject.count(), before, "no subject was created");
    const row = await db.subject.findUniqueOrThrow({ where: { label: "Icon-Old" } });
    const r = await S.updateSubject(none, form({ id: String(row.id), label: "Icon-Old", icon: "nope" }));
    assert.equal(r.ok, false);
    assert.equal(await iconOf("Icon-Old"), null);
  });

  test("a TEACHER cannot set an icon: the action throws and the icon does not change", async () => {
    setSession("TEACHER", "teacher-user");
    const row = await db.subject.findUniqueOrThrow({ where: { label: "Icon-Old" } });
    await assert.rejects(() => S.updateSubject(none, form({ id: String(row.id), label: "Icon-Old", icon: "music" })));
    assert.equal(await iconOf("Icon-Old"), null);
  });

  test("a Grade ignores an icon field entirely", async () => {
    setSession("ADMIN", w.admin.id);
    assert.equal((await G.createGrade(none, form({ label: "Grade-Icon-Test", icon: "chemistry" }))).ok, true);
    const g = await db.grade.findUniqueOrThrow({ where: { label: "Grade-Icon-Test" } });
    assert.equal("icon" in g, false);
  });
});
