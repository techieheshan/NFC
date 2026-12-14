import "@/test-support/no-database";
import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { HeadCounts } from "@/components/attendance/head-counts";
import { MonthStateLine } from "@/components/attendance/month-state";

const figures = (html: string) => [...html.matchAll(/text-\[28px\][^>]*>(\d+)</g)].map((m) => m[1]);

test("head count: registered, attended, did not attend; no payment figure; zero is greyed", () => {
  const html = renderToStaticMarkup(createElement(HeadCounts, { registered: 40, attended: 31, didNotAttend: 9 }));
  for (const w of ["Registered", "Attended", "Did not attend"]) assert.ok(html.includes(`>${w}<`), w);
  assert.deepEqual(figures(html), ["40", "31", "9"]);
  assert.ok(!/paid/i.test(html), "payments are shown once, elsewhere");
  assert.ok(!html.includes("<a "), "not links unless asked");
  assert.ok(renderToStaticMarkup(createElement(HeadCounts, { registered: 0, attended: 0, didNotAttend: 0 })).includes("bg-muted"));
});

test("head count on the class page: three links, the chosen one is marked", () => {
  const html = renderToStaticMarkup(createElement(HeadCounts, { registered: 3, attended: 2, didNotAttend: 1, pick: { active: "absent", href: (k) => `/x?show=${k}` } }));
  assert.equal([...html.matchAll(/<a /g)].length, 3);
  assert.equal([...html.matchAll(/aria-current="true"/g)].length, 1);
  assert.match(html, /aria-current="true"[^>]*href="\/x\?show=absent"|href="\/x\?show=absent"[^>]*aria-current="true"/);
});

test("payment line: each state once, with its word; a zero is not shown", () => {
  const html = renderToStaticMarkup(createElement(MonthStateLine, { counts: { paid: 22, notPaid: 0, overdue: 5, free: 0 }, month: "Dec 2026" }));
  assert.ok(html.includes("Fees for Dec 2026"));
  assert.equal([...html.matchAll(/>Paid</g)].length, 1);
  assert.equal([...html.matchAll(/>Overdue</g)].length, 1);
  assert.ok(!html.includes(">Not paid<") && !html.includes(">Free<"));
  assert.equal(renderToStaticMarkup(createElement(MonthStateLine, { counts: { paid: 0, notPaid: 0, overdue: 0, free: 0 }, month: "Dec 2026" })), "");
});
