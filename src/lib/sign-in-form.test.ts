import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync("src/app/login/page.tsx", "utf8");
const field = readFileSync("src/app/login/password-field.tsx", "utf8");

describe("sign-in form", () => {
  test("the password can be shown, starts hidden, and the button never submits", () => {
    assert.match(page, /<PasswordField /);
    assert.match(field, /useState\(false\)/);
    assert.match(field, /type=\{shown \? "text" : "password"\}/);
    assert.match(field, /type="button"/);
    assert.match(field, /aria-label=\{shown \? "Hide password" : "Show password"\}/);
  });

  test("a refused sign-in keeps the username, in a short cookie and not in the address", () => {
    assert.match(page, /defaultValue=\{prefill \|\| refusedName\}/);
    assert.match(page, /httpOnly: true, .*maxAge: 60/);
    assert.match(page, /redirect\("\/login\?error=1"\)/);
    assert.equal(/redirect\([^)]*username/.test(page), false);
  });
});
