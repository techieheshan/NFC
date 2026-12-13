import { dbSkip, freezeClock, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";

import type { PrismaClient } from "@prisma/client";

/*
 * "Unlock now" on the Staff cards screen. ADMIN only, never your own account, only the failed-attempt count and the lock time change, and every
 * unlock is written to the existing audit trail. A refusal is proven by what comes back (AGENTS 30): the action throws for a STAFF or TEACHER
 * (a server action is its own endpoint), and the page answers with the not-found stub and none of the markup — never by a status code.
 */

const NOW = "2026-11-16T06:00:00Z";
type A = typeof import("./staff-card-actions");
let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let S: A;
let teacherUserId: string;

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const none = { ok: false } as const;
const FUTURE = () => new Date(new Date(NOW).getTime() + 12 * 60_000);

describe("unlock account (database)", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(NOW);
    ({ db } = await import("@/lib/db"));
    S = await import("./staff-card-actions");
    w = await seedWorld(db);
    teacherUserId = (await db.user.create({ data: { username: "teacher-ul", passwordHash: "x", role: "TEACHER" } })).id;
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  const lock = (id: string, failed = 5, until: Date | null = FUTURE()) => db.user.update({ where: { id }, data: { failedLoginCount: failed, lockedUntil: until } });
  const state = (id: string) => db.user.findUniqueOrThrow({ where: { id }, select: { failedLoginCount: true, lockedUntil: true, passwordHash: true, tokenVersion: true, active: true, role: true } });
  const unlockEvents = () => db.quickLoginEvent.findMany({ where: { note: { startsWith: "ADMIN_UNLOCK" } } });

  test("an ADMIN unlocks a locked STAFF login: count 0, lock cleared, nothing else on the login changes, and who/whom/when is written to the audit trail", async () => {
    await lock(w.staff.id);
    const before = await state(w.staff.id);
    setSession("ADMIN", w.admin.id);
    assert.equal((await S.unlockAccount(none, form({ userId: w.staff.id }))).ok, true);
    const after = await state(w.staff.id);
    assert.deepEqual([after.failedLoginCount, after.lockedUntil], [0, null]);
    assert.deepEqual([after.passwordHash, after.tokenVersion, after.active, after.role], [before.passwordHash, before.tokenVersion, before.active, before.role], "only the two lock fields move");
    const [ev] = await unlockEvents();
    assert.deepEqual([ev.userId, ev.note, ev.outcome, ev.method], [w.staff.id, `ADMIN_UNLOCK by ${w.admin.id}`, "SUCCESS", "PASSWORD"]);
    assert.equal(ev.at.getTime(), new Date(NOW).getTime(), "the time is on the row");
  });

  test("never your own account: refused, still locked, nothing logged", async () => {
    await lock(w.admin.id);
    const events = (await unlockEvents()).length;
    setSession("ADMIN", w.admin.id);
    const r = await S.unlockAccount(none, form({ userId: w.admin.id }));
    assert.equal(r.ok, false);
    assert.match(r.error ?? "", /your own account/);
    const s = await state(w.admin.id);
    assert.deepEqual([s.failedLoginCount, s.lockedUntil !== null], [5, true]);
    assert.equal((await unlockEvents()).length, events);
    await db.user.update({ where: { id: w.admin.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  });

  test("STAFF, TEACHER and no session are REFUSED by the action itself, and nothing is written; the ADMIN control works", async () => {
    await lock(w.staff.id);
    const events = (await unlockEvents()).length;
    for (const [role, id] of [["STAFF", w.staff.id], ["TEACHER", teacherUserId], [null, "nobody"]] as const) {
      setSession(role, id);
      await assert.rejects(() => S.unlockAccount(none, form({ userId: w.staff.id })), (e: Error) => e.message === "Not authorised", String(role));
      const s = await state(w.staff.id);
      assert.deepEqual([s.failedLoginCount, s.lockedUntil !== null], [5, true], `${role}: the login is still locked`);
      assert.equal((await unlockEvents()).length, events, `${role}: nothing logged`);
    }
    setSession("ADMIN", w.admin.id);
    assert.equal((await S.unlockAccount(none, form({ userId: w.staff.id }))).ok, true, "the ADMIN control works");
    assert.equal((await state(w.staff.id)).lockedUntil, null);
  });

  test("the screen: ADMIN sees 'Unlock now' next to a locked login; STAFF and TEACHER get not-found and the markup is absent", async () => {
    await lock(w.staff.id, 5);
    const { default: Page } = await import("./page");
    setSession("ADMIN", w.admin.id);
    const html = renderToStaticMarkup(await Page());
    assert.match(html, /Unlock now/);
    assert.match(html, /Locked until/);
    assert.match(html, /5 wrong passwords/);
    for (const [role, id] of [["STAFF", w.staff.id], ["TEACHER", teacherUserId], [null, "nobody"]] as const) {
      setSession(role, id);
      await assert.rejects(() => Page(), /NEXT_NOT_FOUND/, `${role}: the page is not found, so no 'Unlock now' and no list of logins reach them`);
    }
    // an unlocked login shows no unlock button
    setSession("ADMIN", w.admin.id);
    await S.unlockAccount(none, form({ userId: w.staff.id }));
    assert.ok(!renderToStaticMarkup(await Page()).includes("Unlock now"));
  });

  test("an expired lock with a leftover count is cleared and logged; a login that is already free writes nothing; the list shows only a lock still in force", async () => {
    setSession("ADMIN", w.admin.id);
    await lock(w.staff.id, 3, new Date(new Date(NOW).getTime() - 60_000));
    assert.equal((await S.listStaffCards()).users.find((u) => u.userId === w.staff.id)?.lockedUntil, undefined, "a stale timestamp is not shown");
    const n = (await unlockEvents()).length;
    assert.equal((await S.unlockAccount(none, form({ userId: w.staff.id }))).ok, true);
    assert.equal((await state(w.staff.id)).failedLoginCount, 0);
    assert.equal((await unlockEvents()).length, n + 1);
    assert.equal((await S.unlockAccount(none, form({ userId: w.staff.id }))).ok, true);
    assert.equal((await unlockEvents()).length, n + 1, "already free: nothing new is logged");
    assert.equal((await S.unlockAccount(none, form({ userId: "no-such-user" }))).ok, false);
  });

  test("the audit row shows as 'unlocked by <admin>', never as a card sign-in, and it does not feed the card rate limiter (which counts NOT-SUCCESS rows)", async () => {
    setSession("ADMIN", w.admin.id);
    const view = await S.listStaffCards();
    const row = view.events.find((e) => e.unlockedBy);
    assert.ok(row, "an unlock row is in the recent list");
    assert.equal(row.unlockedBy, (await db.user.findUniqueOrThrow({ where: { id: w.admin.id } })).username);
    assert.equal(await db.quickLoginEvent.count({ where: { note: { startsWith: "ADMIN_UNLOCK" }, NOT: { outcome: "SUCCESS" } } }), 0);
  });
});
