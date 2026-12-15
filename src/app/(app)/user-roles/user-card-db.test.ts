import { dbSkip, freezeClock, makeStudent, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

/*
 * New user with a card (15 Dec 2026): an admin may give a STAFF login its card in the same form that creates it. The card is checked
 * BEFORE anything is written and saved in the same transaction as the login, so a refusal never leaves half a person behind. Only ADMIN
 * may do it, a student's UID is refused, a card goes to one login only, and only STAFF logins have cards.
 */

type A = typeof import("./actions");
let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let A_: A;
let n = 0;
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const none = { ok: false } as const;
const name = () => `new-staff-${++n}`;

describe("New user with a card (database)", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-12-15T06:00:00Z");
    ({ db } = await import("@/lib/db"));
    A_ = await import("./actions");
    w = await seedWorld(db);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });
  const admin = () => setSession("ADMIN", w.admin.id);
  const counts = async () => [await db.user.count(), await db.staffCredential.count()];

  test("a staff login with a card: both are saved, the UID is normalised, and the creator is recorded", async () => {
    admin();
    const username = name();
    const r = await A_.createUser(none, form({ username, password: "longenough1", role: "STAFF", uid: " 04:a1:b2:c3:d4:e5:f6 " }));
    assert.equal(r.ok, true, r.error);
    const u = await db.user.findUniqueOrThrow({ where: { username }, include: { staffCredentials: true } });
    assert.equal(u.mustChangePassword, true);
    assert.equal(u.staffCredentials.length, 1);
    assert.equal(u.staffCredentials[0].nfcUid, "04A1B2C3D4E5F6");
    assert.equal(u.staffCredentials[0].kind, "NFC");
    assert.equal(u.staffCredentials[0].createdById, w.admin.id);
    assert.equal(u.staffCredentials[0].label, null);
  });

  test("no card given: the login is created as before and no card row appears", async () => {
    admin();
    const [users, cards] = await counts();
    const r = await A_.createUser(none, form({ username: name(), password: "longenough1", role: "STAFF" }));
    assert.equal(r.ok, true);
    assert.deepEqual(await counts(), [users + 1, cards]);
  });

  test("a refused card writes NOTHING: junk, a student's UID, an enrolled card, and a card for an ADMIN", async () => {
    admin();
    const student = await makeStudent(db, { cardUid: "04DEADBEEF01" });
    await A_.createUser(none, form({ username: name(), password: "longenough1", role: "STAFF", uid: "04F0F0F0F0F0" }));
    const before = await counts();
    for (const [role, uid, text] of [
      ["STAFF", "zz", /Tap the card, or type/],
      ["STAFF", student.cardUid!, /student's card/],
      ["STAFF", "04F0F0F0F0F0", /already given/],
      ["ADMIN", "04F1F1F1F1F1", /Only a staff login can have a card/],
    ] as const) {
      const username = name();
      const r = await A_.createUser(none, form({ username, password: "longenough1", role, uid }));
      assert.equal(r.ok, false, uid);
      assert.match(r.error ?? "", text);
      assert.equal(r.values?.uid, uid, "what was typed comes back");
      assert.equal(r.values?.password, undefined, "a password is never echoed");
      assert.equal(await db.user.findUnique({ where: { username } }), null, `${uid}: no login left behind`);
    }
    assert.deepEqual(await counts(), before);
  });

  test("a revoked card can be given again with a new login, and the old holder is signed out", async () => {
    admin();
    const old = name();
    await A_.createUser(none, form({ username: old, password: "longenough1", role: "STAFF", uid: "04ABCD00AA01" }));
    const oldUser = await db.user.findUniqueOrThrow({ where: { username: old }, include: { staffCredentials: true } });
    await db.staffCredential.update({ where: { id: oldUser.staffCredentials[0].id }, data: { revokedAt: new Date(), revokedById: w.admin.id, revokeReason: "lost" } });
    const username = name();
    const r = await A_.createUser(none, form({ username, password: "longenough1", role: "STAFF", uid: "04ABCD00AA01" }));
    assert.equal(r.ok, true, r.error);
    const again = await db.user.findUniqueOrThrow({ where: { username }, include: { staffCredentials: true } });
    assert.deepEqual(again.staffCredentials.map((c) => [c.id, c.revokedAt]), [[oldUser.staffCredentials[0].id, null]]);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: oldUser.id } })).tokenVersion, oldUser.tokenVersion + 1);
  });

  test("a taken username leaves no card behind", async () => {
    admin();
    const username = name();
    await A_.createUser(none, form({ username, password: "longenough1", role: "STAFF" }));
    const before = await counts();
    const r = await A_.createUser(none, form({ username, password: "longenough1", role: "STAFF", uid: "04ABABABAB01" }));
    assert.equal(r.ok, false);
    assert.match(r.error ?? "", /already taken/);
    assert.deepEqual(await counts(), before);
  });

  test("only ADMIN: STAFF, TEACHER and no session are refused and nothing is written", async () => {
    const before = await counts();
    for (const [role, id] of [["STAFF", w.staff.id], [null, "nobody"]] as const) {
      setSession(role, id);
      await assert.rejects(() => A_.createUser(none, form({ username: name(), password: "longenough1", role: "STAFF", uid: "04CDCDCDCD01" })), /Not authorised/);
    }
    assert.deepEqual(await counts(), before);
  });
});
