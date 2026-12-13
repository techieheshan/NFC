import { test } from "node:test";
import assert from "node:assert/strict";

import { allowedEdits, digitsOf, looksLikeNumber, matchName, prefixDistance, wordCost, words } from "@/lib/name-match";

const kind = (q: string, name: string) => matchName(q, name)?.kind ?? "none";

test("words: capitals, accents, punctuation and extra spaces are ignored", () => {
  assert.deepEqual(words("  NIMAL   perera "), ["nimal", "perera"]);
  assert.deepEqual(words("Dilini-Jayasinghe (Jr.)"), ["dilini", "jayasinghe", "jr"]);
  assert.deepEqual(words("Zoë  Fernández"), ["zoe", "fernandez"]);
  assert.deepEqual(words("නිමල් පෙරේරා"), words("නිමල් පෙරේරා"), "Sinhala is kept as letters");
  assert.equal(words("නිමල් පෙරේරා").length, 2);
  assert.deepEqual(words("   "), []);
});

test("the brief's example: 'nimal pere' finds Nimal Perera, Nimali Pereira and Nimal Peiris", () => {
  assert.equal(kind("nimal pere", "Nimal Perera"), "exact");
  assert.equal(kind("nimal pere", "Nimali Pereira"), "exact", "both words are the start of a name word");
  assert.equal(kind("nimal pere", "Nimal Peiris"), "close", "two letters away: a close name");
});

test("any order, any case, extra spaces", () => {
  for (const q of ["perera nimal", "PERERA   Nimal", " nimal perera ", "Nimal", "per"]) assert.equal(kind(q, "Nimal Perera"), "exact", q);
});

test("one or two letters wrong are forgiven (close), the cost says how far", () => {
  assert.deepEqual(matchName("nimel perera", "Nimal Perera"), { kind: "close", cost: 1 });
  assert.deepEqual(matchName("nmal perera", "Nimal Perera"), { kind: "close", cost: 1 });
  assert.deepEqual(matchName("nimal pererra", "Nimal Perera"), { kind: "close", cost: 1 });
  assert.deepEqual(matchName("jayasinge", "Dilini Jayasinghe"), { kind: "close", cost: 1 });
  assert.deepEqual(matchName("dilni jaysinhe", "Dilini Jayasinghe"), { kind: "close", cost: 3 });
});

test("no false matches for unrelated names", () => {
  assert.equal(kind("nimal pere", "Kamal Silva"), "none");
  assert.equal(kind("nimal pere", "Nimal Fernando"), "none", "every typed word needs its own match");
  assert.equal(kind("pere", "Fernando"), "none", "the first letter is never forgiven");
  assert.equal(kind("pere", "Kamal Silva"), "none");
  assert.equal(kind("amali", "Kamal Perera"), "none");
  assert.equal(kind("nimal nimal", "Nimal Perera"), "none", "two typed words cannot share one name word");
  assert.equal(kind("silva", "Sahan Fernando"), "none");
  assert.equal(kind("ab", "Ac Silva"), "none", "two letters: no typo forgiven");
  assert.equal(kind("abc", "Axy Silva"), "none", "three letters: only one wrong");
  assert.equal(kind("tharushi", "Tharindu Silva"), "none", "three letters wrong is too many");
});

test("more typed words than the name has never match; an empty query never matches", () => {
  assert.equal(kind("nimal perera silva", "Nimal Perera"), "none");
  assert.equal(matchName("", "Nimal Perera"), null);
  assert.equal(matchName("  ", "Nimal Perera"), null);
});

test("the best pairing wins when a word could match two name words", () => {
  assert.deepEqual(matchName("silva sil", "Silva Silvester"), { kind: "exact", cost: 0 });
});

test("prefixDistance and its early exit; allowed edits by length", () => {
  assert.equal(prefixDistance("pere", "peiris"), 2);
  assert.equal(prefixDistance("pere", "perera"), 0);
  assert.equal(prefixDistance("abcdef", "zzzzzzzz", 2), 3, "stops early with limit + 1");
  assert.deepEqual([1, 2, 3, 4, 9].map(allowedEdits), [0, 0, 1, 2, 2]);
  assert.equal(wordCost("pe", "perera"), 0);
  assert.equal(wordCost("px", "perera"), null);
  assert.equal(wordCost("1000", "10"), null, "digits are never typo-forgiven");
  assert.equal(wordCost("10", "1000"), 0, "but a number may be typed in part");
});

test("numbers: part of a card number or the last digits of a phone", () => {
  assert.equal(looksLikeNumber("2000"), true);
  assert.equal(looksLikeNumber("0186 0001-2000"), true);
  assert.equal(looksLikeNumber("12"), false, "too short to mean anything");
  assert.equal(looksLikeNumber("nimal 2"), false);
  assert.equal(digitsOf("077-123 4567"), "0771234567");
});

test("several thousand names: fast enough for a counter (well under a second)", () => {
  const first = ["Nimal", "Kamal", "Sahan", "Dilini", "Amali", "Heshan", "Tharushi", "Chamara", "Ruwan", "Ishara"];
  const last = ["Perera", "Silva", "Fernando", "Jayasinghe", "Peiris", "Pereira", "Bandara", "Wickramasinghe", "Dias", "Gunawardena"];
  const names: string[] = [];
  for (let i = 0; i < 5000; i++) names.push(`${first[i % 10]}${i % 7 ? "" : "i"} ${last[(i * 7) % 10]} ${i}`);
  const t = performance.now();
  const hits = names.filter((n) => matchName("nimal pere", n));
  const ms = performance.now() - t;
  assert.ok(hits.length > 0);
  assert.ok(ms < 1000, `${ms.toFixed(0)} ms`);
});
