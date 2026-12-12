import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import type { PrismaClient } from "@prisma/client";

/*
 * Reports > Payment details, rendered for real: the screen, the print page and the CSV route.
 * ADMIN only, and a refusal is asserted by CONTENT (rule 30): the not-found screen or a bare 404, none of the data.
 */

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let Screen: typeof import("@/app/(app)/reports/payment-details/page").default;
let Print: typeof import("@/app/(app)/reports/payment-details/print/page").default;
let csv: typeof import("@/app/(app)/reports/payment-details/csv/route");
let pd: typeof import("@/lib/payment-details");
let q: typeof import("@/lib/payment-details-query");

const screen = async (p: Record<string, string> = { month: "2026-11" }) => renderToStaticMarkup(await Screen({ searchParams: Promise.resolve(p) }));
const print = async (p: Record<string, string> = { month: "2026-11" }) => renderToStaticMarkup(await Print({ searchParams: Promise.resolve(p) }));
const getCsv = (qs: string) => csv.GET(new Request(`http://local/reports/payment-details/csv?${qs}`));

describe("the Payment details pages against a real database", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-11-20T06:00:00Z");
    ({ db } = await import("@/lib/db"));
    ({ default: Screen } = await import("@/app/(app)/reports/payment-details/page"));
    ({ default: Print } = await import("@/app/(app)/reports/payment-details/print/page"));
    csv = await import("@/app/(app)/reports/payment-details/csv/route");
    pd = await import("@/lib/payment-details");
    q = await import("@/lib/payment-details-query");
    w = await seedWorld(db, { admissionFee: "1300", smartCardFee: "500" });
    const course = await makeCourse(db, w, { teacherId: (await makeTeacher(db)).id, fee: "2500", name: "DetailsPage" });
    await db.staff.create({ data: { name: "Admin Person" } }).then((st) => db.user.update({ where: { id: w.admin.id }, data: { staffId: st.id } }));
    let k = 0;
    const pay = async (at: string, amount: string, o: { cancelled?: boolean; name?: string } = {}) => {
      const s = await makeStudent(db, { admissionPaid: true });
      if (o.name) await db.student.update({ where: { id: s.id }, data: { name: o.name } });
      await enrol(db, { studentId: s.id, courseId: course.id, tierId: w.tiers.FULL.id, since: "2026-08-05T06:00:00Z" });
      await db.payment.create({
        data: {
          kind: "CLASS", studentId: s.id, amount, paidAt: new Date(at), takenById: w.staff.id, courseId: course.id,
          billingYear: 2026, billingMonth: 11, feeTierId: w.tiers.FULL.id, transactionRef: `P-${++k}`, cancelled: o.cancelled ?? false,
          ...(o.cancelled ? { cancelledById: w.admin.id, cancelledAt: new Date(at), cancelReason: "typed twice" } : {}),
        },
      });
    };
    await pay("2026-11-03T04:00:00Z", "2500.00", { name: "නිමල් පෙරේරා" });
    await pay("2026-11-03T05:00:00Z", "2500.00");
    await pay("2026-11-04T05:00:00Z", "1250.00");
    await pay("2026-11-04T06:00:00Z", "2500.00", { cancelled: true });
    await pay("2026-10-31T05:00:00Z", "9999.00"); // October: never in a November figure
    setSession("ADMIN", w.admin.id);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("STAFF, TEACHER and a signed-out visitor get not-found from the screen and the print page, by content", async () => {
    for (const role of [null, "TEACHER", "STAFF"] as const) {
      setSession(role, role === "STAFF" ? w.staff.id : "x");
      let content = "";
      await assert.rejects(async () => { content = await screen(); }, { message: "NEXT_NOT_FOUND" }, `${role} screen`);
      await assert.rejects(async () => { content = await print(); }, { message: "NEXT_NOT_FOUND" }, `${role} print`);
      assert.equal(content, "");
    }
    setSession("ADMIN", w.admin.id);
  });

  test("the CSV route answers 404 'Not found' with no data to everyone but ADMIN", async () => {
    for (const role of [null, "TEACHER", "STAFF"] as const) {
      setSession(role, role === "STAFF" ? w.staff.id : "x");
      const res = await getCsv("month=2026-11");
      assert.equal(res.status, 404, String(role));
      const body = await res.text();
      assert.equal(body, "Not found");
    }
    setSession("ADMIN", w.admin.id);
  });

  test("ADMIN: the screen shows the month's totals, never October's, and the cancelled row is not counted", async () => {
    const out = await screen();
    assert.match(out, /Rs\. 6,250\.00/);
    assert.ok(!out.includes("9,999.00"), "an October payment is not in November");
    assert.match(out, /1 cancelled payment row, Rs\. 2,500\.00, not counted/);
    assert.match(out, /Tuesday 3 November 2026/);
    assert.ok(!out.includes("නිමල්"), "no rows are rendered until a day is opened");
  });

  test("ADMIN: opening a day lists that day's payments only, with receipt numbers and the cancelled row marked", async () => {
    const out = await screen({ month: "2026-11", day: "2026-11-04" });
    assert.match(out, /XN-\d+/);
    assert.match(out, /Cancelled, not counted: typed twice/);
    assert.ok(!out.includes("නිමල්"), "the 3rd is not open");
    const third = await screen({ from: "2026-11-01", to: "2026-11-30", day: "2026-11-03" });
    assert.ok(third.includes("නිමල් පෙරේරා"), "a Sinhala name renders unchanged");
    const junk = await screen({ month: "2026-11", day: "2027-01-01" });
    assert.ok(!/XN-\d/.test(junk), "a day outside the range opens nothing");
  });

  test("a range over 31 days says so and shows no figures; the CSV is still offered", async () => {
    const out = await screen({ from: "2026-09-01", to: "2026-11-15" });
    assert.match(out, /Range too long, choose 31 days or less\./);
    assert.match(out, /is 76 days/);
    assert.ok(!out.includes("Summary by day"));
    assert.match(out, /href="\/reports\/payment-details\/csv\?from=2026-09-01&amp;to=2026-11-15"/);
    const p = await print({ from: "2026-09-01", to: "2026-11-15" });
    assert.match(p, /Range too long/);
    assert.ok(!p.includes("pd-sheet") && !p.includes("pd-measure"));
  });

  test("junk in the address is ignored: the current month so far", async () => {
    const out = await screen({ month: "2026-13", from: "nope" });
    assert.match(out, /Sunday 1 November 2026 to Friday 20 November 2026/);
  });

  test("ADMIN: the print page carries every row of the range, the admin's name, and the same totals", async () => {
    const out = await print();
    assert.match(out, /Generated .* \(Colombo time\) by Admin Person\./);
    assert.ok(out.includes("නිමල් පෙරේරා"));
    assert.match(out, /Rs\. 6,250\.00/);
    assert.match(out, /CANCELLED/);
    assert.ok(!out.includes("9,999.00"));
  });

  test("ADMIN: the CSV is exactly the shaping's CSV, a file download, and over 366 days is refused in words", async () => {
    const res = await getCsv("from=2026-11-01&to=2026-11-30");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-disposition"), 'attachment; filename="payments-2026-11-01_to_2026-11-30.csv"');
    assert.equal(res.headers.get("cache-control"), "no-store");
    const expected = pd.paymentDetailsCsv((await q.loadPaymentDetails("2026-11-01", "2026-11-30")).recs);
    assert.equal(Buffer.from(await res.arrayBuffer()).toString("utf8"), expected);
    const long = await getCsv("from=2025-01-01&to=2026-11-30");
    assert.equal(long.status, 400);
    assert.match(await long.text(), /choose 366 days or less/);
  });

  test("the Reports page's way in is the ADMIN's alone, in the source", () => {
    const reports = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "reports", "page.tsx"), "utf8");
    assert.match(reports, /user\.role === "ADMIN" && \(\s*<Button[^>]*>\s*<Link href="\/reports\/payment-details">/);
  });
});
