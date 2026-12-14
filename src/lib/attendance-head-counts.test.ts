import "@/test-support/no-database";
import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { HeadCounts } from "@/components/attendance/head-counts";

test("headcounts: five figures at 28 px, each with a word; zero is greyed; Not paid = not paid + overdue", () => {
  const html = renderToStaticMarkup(createElement(HeadCounts, { inClass: 40, attended: 31, didNotAttend: 9, states: { paid: 22, notPaid: 10, overdue: 5, free: 3 } }));
  for (const w of ["In class", "Attended", "Did not attend", "Paid", "Not paid"]) assert.ok(html.includes(`>${w}<`), w);
  const figures = [...html.matchAll(/text-\[28px\][^>]*>(\d+)</g)].map((m) => m[1]);
  assert.deepEqual(figures, ["40", "31", "9", "22", "15"]);
  const zero = renderToStaticMarkup(createElement(HeadCounts, { inClass: 0, attended: 0, didNotAttend: 0, states: { paid: 0, notPaid: 0, overdue: 0, free: 0 } }));
  assert.ok(zero.includes("bg-muted"));
});
