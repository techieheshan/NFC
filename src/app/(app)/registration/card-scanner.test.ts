import "@/test-support/server-stubs";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/* Registration start (board "Registration"): the three things are there, and HOW a card is identified did not change (AGENTS 12). */

const SRC = readFileSync(new URL("./card-scanner.tsx", import.meta.url), "utf8");

test("the start screen offers the card tile, Scan QR and Name or number", async () => {
  const { CardScanner } = await import("./card-scanner");
  const html = renderToStaticMarkup(createElement(CardScanner, { onIdentify: () => {}, busy: false }));
  assert.match(html, /Scan QR/);
  assert.match(html, /Name or number/);
  assert.match(html, /Turn the card reader on|Card reader listening/);
  assert.match(html, /Known card: the student opens\. New card: the new-student form opens with the card filled in\./);
});

test("identifiers are captured exactly as before: a tap is cardUid, a QR scan is cardNumber, typing sends either (trimmed), all through onIdentify", () => {
  assert.ok(SRC.includes("onIdentify({ cardUid: uid })"), "NFC tap -> cardUid");
  assert.ok(SRC.includes("onIdentify({ cardNumber: value })"), "QR -> cardNumber");
  assert.ok(SRC.includes("cardUid: manualUid.trim() || undefined") && SRC.includes("cardNumber: manualNumber.trim() || undefined"), "typed -> either, trimmed");
  assert.ok(!/normalizeCard/.test(SRC), "no second normaliser here: the server action normalises");
  assert.ok(/useNfcScan\(.{0,120}autoStart: true/.test(SRC.replace(/\s+/g, " ")), "the reader arms itself on arrival");
});
