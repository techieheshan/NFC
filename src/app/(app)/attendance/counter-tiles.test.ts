import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CounterTiles } from "./counter-tiles";

describe("the three counter tiles", () => {
  const html = renderToStaticMarkup(createElement(CounterTiles, { counters: { markedHere: 5, sent: 3, waiting: 2, needsLook: 1 } }));
  const tile = (k: string) => new RegExp(`data-tile="${k}"[^>]*><p[^>]*>(\\d+)</p><p[^>]*>([^<]*)</p>`).exec(html)!;

  test("each tile shows its number AND its word (colour is never the only signal)", () => {
    assert.deepEqual([tile("marked")[1], tile("marked")[2]], ["5", "Marked here today"]);
    assert.deepEqual([tile("sent")[1], tile("sent")[2]], ["3", "Sent"]);
    assert.deepEqual([tile("waiting")[1], tile("waiting")[2]], ["2", "Waiting"]);
  });
  test("Marked here is Sent + Waiting as given", () => {
    assert.equal(Number(tile("marked")[1]), Number(tile("sent")[1]) + Number(tile("waiting")[1]));
  });
  test("grey, green, orange", () => {
    assert.match(html, /data-tile="marked"[^>]*bg-\[#F1EFF6\]/);
    assert.match(html, /data-tile="sent"[^>]*bg-\[#D6F2DF\]/);
    assert.match(html, /data-tile="waiting"[^>]*bg-\[#FFE9CF\]/);
  });
  test("no modern-only CSS", () => {
    assert.doesNotMatch(html, /oklch|color-mix|dvh|svh|:has\(/);
  });
});
