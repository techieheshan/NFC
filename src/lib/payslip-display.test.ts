import "@/test-support/no-database";
import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { PayslipSheet } from "@/app/(app)/payslips/voucher/sheet";
import { PAYSLIP_PARTS, SHOW_ALL, payslipShowFrom, type PayslipShow } from "@/lib/payslip-display";
import { redactPayslipReport } from "@/lib/payslip-redact";
import type { Payslip, PayslipReport } from "@/lib/payslips";
import { SETTING_SPECS } from "@/lib/settings";

/* What a payslip shows is switched in Settings. Display only: a switch never changes a figure. */

const slip: Payslip = {
  teacherId: 1, teacher: "Mr. A", payingStudents: 7, lineCards: 9,
  tierCounts: [{ code: "FULL", label: "Full", students: 7 }],
  courses: [{ courseId: 1, course: "ICT", sharePercent: "27.00", payingStudents: 7, collected: "8888.00", instituteShare: "2399.76", teacherShare: "6488.24" }],
  lines: [{ courseId: 1, course: "ICT", billingLabel: "Nov 2026", billingOrder: 24323, cards: 9, rate: "987.00", gross: "8888.00", sharePercent: "27.00", instituteShare: "2399.76", teacherShare: "6488.24" }],
  advanceLines: [{ date: "2026-11-05", reason: "Tutes", amount: "500.00", authorizedBy: "Boss" }],
  adjustmentLines: [{ adjustmentId: 1, title: "Banner", amount: "100.00", sign: "-", consentNote: "Said yes", consentOn: "2026-11-09", kind: "SHARED_EXPENSE" }],
  adjustmentsNet: "-100.00",
  totalCollected: "8888.00", totalInstituteShare: "2399.76", totalTeacherShare: "6488.24", advances: "500.00", finalSalary: "5888.24",
};
const allOff = Object.fromEntries(PAYSLIP_PARTS.map((p) => [p.part, false])) as PayslipShow;
const render = (show?: PayslipShow) =>
  renderToStaticMarkup(createElement(PayslipSheet, { slip, teacher: { name: "Mr. A", nic: "N-123", phone: "0771234567" }, monthLabel: "Nov 2026", range: "1 Nov 2026 → 30 Nov 2026", ...(show ? { show } : {}) }));

test("a missing setting means shown; only 'off' hides", () => {
  assert.deepEqual(payslipShowFrom(() => undefined), SHOW_ALL);
  assert.equal(payslipShowFrom((k) => (k === "payslip_show_rate" ? "off" : null)).rate, false);
});

test("every part has its own Settings switch, on by default", () => {
  for (const p of PAYSLIP_PARTS) {
    const spec = SETTING_SPECS.find((s) => s.key === p.key);
    assert.ok(spec && spec.kind === "toggle" && spec.fallback === "on" && spec.group === "payslip", p.key);
  }
});

test("with everything off the sheet still adds up: teacher share, advances, adjustment, final salary", () => {
  const out = render(allOff);
  for (const gone of ["Institute share", ">Institute</th>", "Inst %", "27.00%", "2,399.76", "8,888.00", "987.00", "Gross", ">Rate<", ">Cards<", "students", "N-123", "0771234567", "Tutes", "Boss", "Said yes", "signature"]) {
    assert.ok(!out.includes(gone), gone);
  }
  for (const kept of ["Teacher share", "6,488.24", "Advances taken", "-500.00", "Adjustment: Banner", "-100.00", "Final salary", "5,888.24"]) {
    assert.ok(out.includes(kept), kept);
  }
});

test("each table row has as many cells as the header, whatever is switched off", () => {
  for (const p of PAYSLIP_PARTS) {
    const table = render({ ...SHOW_ALL, [p.part]: false }).split("</table>")[0];
    const cells = (row: string) => (row.match(/<t[hd][ >]/g) ?? []).length + (/colSpan="2"|colspan="2"/.test(row) ? 1 : 0);
    const counts = new Set(table.split("</tr>").filter((r) => r.includes("<tr")).map(cells));
    assert.equal(counts.size, 1, p.part);
  }
});

test("a teacher's report is blanked on the server; with everything on it is the same object", () => {
  const report: PayslipReport = { year: 2026, month: 11, label: "Nov 2026", slips: [slip] };
  assert.equal(redactPayslipReport(report, SHOW_ALL), report);
  const sent = JSON.stringify(redactPayslipReport(report, { ...SHOW_ALL, institutePercent: false, instituteMoney: false }));
  assert.ok(!sent.includes("27.00") && !sent.includes("2399.76"));
  const bare = redactPayslipReport(report, allOff).slips[0];
  for (const hidden of ["8888", "987", "2399", "Boss", "Tutes", "Said yes"]) assert.ok(!JSON.stringify(bare).includes(hidden), hidden);
  assert.equal(bare.finalSalary, "5888.24");
  assert.equal(bare.totalTeacherShare, "6488.24");
  assert.equal(bare.advances, "500.00");
});
