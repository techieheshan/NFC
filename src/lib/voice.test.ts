import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import path from "node:path";

import { CLIPS, clipUrl, markedClip, noteCardTap, outsideClip, payClip, takeCardTap } from "./voice";

describe("spoken words", () => {
  test("every clip ships with the app", () => {
    for (const clip of CLIPS) {
      const file = path.join(process.cwd(), "public", clipUrl(clip));
      assert.ok(existsSync(file) && statSync(file).size > 1000, clip);
    }
  });

  test("a mark says paid, not paid, or only marked for a free student", () => {
    assert.deepEqual((["green", "red", "darkred", "grey"] as const).map(markedClip), ["marked-paid", "marked-not-paid", "marked-not-paid", "marked"]);
  });

  test("outside the window: too early, closed, or no class", () => {
    assert.equal(outsideClip("ICT — attendance opens at 3:00 PM"), "too-early");
    assert.equal(outsideClip("ICT — attendance closed at 3:00 PM"), "class-closed");
    assert.equal(outsideClip("No class open right now."), "no-class");
  });

  test("a card on Payment: not paid if any class owes, silent when there is nothing to pay", () => {
    assert.equal(payClip([{ free: false, cardMonth: null }, { free: false, cardMonth: {} }]), "not-paid");
    assert.equal(payClip([{ free: false, cardMonth: null }]), "paid");
    assert.equal(payClip([{ free: true, cardMonth: null }]), null);
    assert.equal(payClip([]), null);
  });

  test("a card tap is noted once, for that student only", () => {
    noteCardTap(7);
    assert.equal(takeCardTap(8), false);
    assert.equal(takeCardTap(7), false, "another student's screen cleared it");
    noteCardTap(7);
    assert.equal(takeCardTap(7), true);
    assert.equal(takeCardTap(7), false);
  });
});
