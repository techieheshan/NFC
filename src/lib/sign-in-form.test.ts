import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync("src/app/login/page.tsx", "utf8");
const field = readFileSync("src/components/password-field.tsx", "utf8");

describe("sign-in form", () => {
  test("the password can be shown, starts hidden, and the button never submits", () => {
    assert.match(page, /<PasswordField /);
    assert.match(field, /useState\(false\)/);
    assert.match(field, /type=\{shown \? "text" : "password"\}/);
    assert.match(field, /type="button"/);
    assert.match(field, /aria-label=\{shown \? "Hide password" : "Show password"\}/);
  });

  test("every box on Change password has the button too", () => {
    const form = readFileSync("src/app/change-password/change-password-form.tsx", "utf8");
    assert.equal(form.split("<PasswordField ").length - 1, 3);
    assert.equal(/type="password"/.test(form), false);
    for (const id of ["current", "password", "confirm"]) assert.match(form, new RegExp(`<PasswordField id="${id}" autoComplete=`));
  });

  test("a refused sign-in keeps the username, in a short cookie and not in the address", () => {
    assert.match(page, /defaultValue=\{prefill \|\| refusedName\}/);
    assert.match(page, /httpOnly: true, .*maxAge: 60/);
    assert.match(page, /redirect\("\/login\?error=1"\)/);
    assert.equal(/redirect\([^)]*username/.test(page), false);
  });
});
