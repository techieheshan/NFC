import { describe, test } from "node:test";
import assert from "node:assert/strict";
import nextConfig, { securityHeaders } from "../../next.config";

describe("security headers", () => {
  test("every path gets the three headers, and the frame rule is SAMEORIGIN (the PDF draws a same-site iframe)", async () => {
    const rules = await nextConfig.headers!();
    assert.equal(rules.length, 1);
    assert.equal(rules[0].source, "/:path*");
    const h = Object.fromEntries(rules[0].headers.map((x) => [x.key, x.value]));
    assert.equal(h["X-Frame-Options"], "SAMEORIGIN");
    assert.equal(h["X-Content-Type-Options"], "nosniff");
    assert.equal(h["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.equal(securityHeaders.length, 3);
  });
  test("the Next version banner is off", () => {
    assert.equal(nextConfig.poweredByHeader, false);
  });
});
