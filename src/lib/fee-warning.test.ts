import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { zeroFeeWarning } from "@/lib/fee-warning";

test("a counter fee that is 0, empty, missing or not a number warns; a real fee does not", () => {
  for (const key of ["admission_fee", "smart_card_fee"]) {
    for (const value of ["0", "", "0.00", undefined, "abc"]) assert.match(zeroFeeWarning(key, value) ?? "", /Rs 0/, `${key} ${value}`);
    assert.equal(zeroFeeWarning(key, "500"), null);
  }
});

test("other settings never warn at 0", () => {
  for (const key of ["default_institute_fee", "extra_one_off_max_price", "quick_login_max_in_a_row"]) assert.equal(zeroFeeWarning(key, "0"), null, key);
});

test("the Settings screen shows it on the folded group and on the fee's own row", () => {
  const src = readFileSync("src/app/(app)/settings/settings-screen.tsx", "utf8");
  assert.match(src, /zeroFeeWarning\(r\.key, r\.value\)/);
  assert.match(src, /zeroFeeWarning\(row\.key, row\.value\)/);
});
