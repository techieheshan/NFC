import { dbSkip, openTestDatabase, type TestDatabase } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

describe("a new teacher login", { skip: dbSkip }, () => {
  let handle: TestDatabase;
  let db: PrismaClient;

  before(async () => {
    handle = await openTestDatabase();
    ({ db } = await import("@/lib/db"));
  });
  after(async () => {
    await db?.$disconnect();
    await handle?.drop();
  });

  test("must choose their own password at first sign-in", async () => {
    const { createTeacher } = await import("@/app/(app)/admin/teachers/actions");
    setSession("ADMIN");
    const form = new FormData();
    form.set("name", "T New Teacher");
    form.set("username", "t-new-teacher");
    form.set("password", "typed-by-admin-1");
    assert.deepEqual(await createTeacher({ ok: false }, form), { ok: true });
    const user = await db.user.findUniqueOrThrow({ where: { username: "t-new-teacher" } });
    assert.equal(user.role, "TEACHER");
    assert.equal(user.mustChangePassword, true);
  });
});
