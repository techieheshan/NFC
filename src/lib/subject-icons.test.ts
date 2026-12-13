import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { NEUTRAL_SUBJECT_ICON, SUBJECT_ICONS, SUBJECT_ICON_KEYS, SubjectIcon, isSubjectIconKey, subjectIcon } from "./subject-icons";

test("every offered key is a plain lower-case word and the neutral icon is one of them", () => {
  for (const k of SUBJECT_ICON_KEYS) assert.match(k, /^[a-z]+$/);
  assert.ok(SUBJECT_ICON_KEYS.includes(NEUTRAL_SUBJECT_ICON));
  assert.equal(new Set(Object.values(SUBJECT_ICONS)).size, SUBJECT_ICON_KEYS.length, "no two keys draw the same icon");
});

test("only a real key passes; inherited property names and junk do not", () => {
  assert.equal(isSubjectIconKey("chemistry"), true);
  for (const bad of ["", "CHEMISTRY", "constructor", "toString", "__proto__", null, undefined, 3]) assert.equal(isSubjectIconKey(bad), false, String(bad));
});

test("null or unknown draws the neutral icon and never throws", () => {
  const neutral = subjectIcon(NEUTRAL_SUBJECT_ICON);
  for (const k of [null, undefined, "", "nope", "constructor"]) assert.equal(subjectIcon(k), neutral);
  assert.match(renderToStaticMarkup(createElement(SubjectIcon, { icon: "nope" })), /<svg/);
});
