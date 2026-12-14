import { before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

/*
 * Counter sound fix. A fake AudioContext records what is scheduled, so the numbers (when, how loud, which pitch) are pinned without a speaker.
 * `window` and `document` are faked BEFORE sounds.ts is loaded, because it listens for the first gesture as it loads.
 */

type Node = { kind: "osc" | "gain"; freq?: number; type?: string; startAt?: number; peak?: number; set: [number, number][]; ramps: [number, number][] };
const created: Node[] = [];
let clock = 100;
let state: "running" | "suspended" = "running";
let resumeCalls = 0;
let advanceOnResume = 0;

class FakeContext {
  destination = {};
  get currentTime() { return clock; }
  get state() { return state; }
  async resume() { resumeCalls++; state = "running"; clock += advanceOnResume; }
  createOscillator() {
    const n: Node = { kind: "osc", set: [], ramps: [] };
    created.push(n);
    const self = { frequency: { set value(v: number) { n.freq = v; } }, set type(v: string) { n.type = v; }, connect: (g: unknown) => g, start: (t: number) => { n.startAt = t; }, stop: () => {} };
    return self;
  }
  createGain() {
    const n: Node = { kind: "gain", set: [], ramps: [] };
    created.push(n);
    const self = { gain: { setValueAtTime: (v: number, t: number) => n.set.push([v, t]), exponentialRampToValueAtTime: (v: number, t: number) => { n.ramps.push([v, t]); n.peak = Math.max(n.peak ?? 0, v); } }, connect: (d: unknown) => d };
    return self;
  }
}

const listeners = new Map<string, number>();
const g = globalThis as unknown as Record<string, unknown>;
g.window = { AudioContext: FakeContext };
g.document = {
  addEventListener: (type: string) => listeners.set(type, (listeners.get(type) ?? 0) + 1),
  removeEventListener: (type: string) => listeners.set(type, (listeners.get(type) ?? 1) - 1),
};

let sounds: typeof import("./sounds");
before(async () => {
  sounds = await import("./sounds");
});

const reset = () => { created.length = 0; clock = 100; state = "running"; resumeCalls = 0; advanceOnResume = 0; };
const oscs = () => created.filter((n) => n.kind === "osc");
const gains = () => created.filter((n) => n.kind === "gain");
const peaks = () => gains().map((n) => n.peak);

test("the tick is scheduled synchronously on the call (no await), 1800 Hz, 40 ms, 30 ms from now", () => {
  reset();
  sounds.playHeard();
  assert.equal(oscs().length, 1, "scheduled before playHeard returned");
  assert.equal(oscs()[0].freq, 1800);
  assert.ok(Math.abs((oscs()[0].startAt ?? 0) - (100 + 0.03)) < 1e-9);
  assert.deepEqual(peaks(), [0.9]);
  const [, endT] = gains()[0].ramps[1];
  assert.ok(Math.abs(endT - (100 + 0.03 + 0.04)) < 1e-9, "40 ms long");
});

test("the outcome tones are square waves peaking at 0.9 and keep their pitches", () => {
  for (const [name, fn, freqs] of [
    ["success", sounds.playSuccess, [880, 1320]],
    ["already marked", sounds.playAlreadyMarked, [660, 660]],
    ["needs a choice", sounds.playNeedsChoice, [1046, 1046, 1046]],
    ["marked but owes", sounds.playMarkedButOwes, [880, 1320, 440]],
  ] as const) {
    reset();
    fn();
    assert.deepEqual(oscs().map((o) => o.freq), freqs, name);
    assert.ok(peaks().every((p) => p === 0.9), `${name}: every blip peaks at 0.9`);
    assert.ok(oscs().every((o) => o.type === "square"), `${name}: square`);
  }
});

test("the reject buzz is 300 Hz sawtooth at 0.9, still lower than every success tone", () => {
  reset();
  sounds.playReject();
  assert.equal(oscs()[0].freq, 300);
  assert.equal(oscs()[0].type, "sawtooth");
  assert.deepEqual(peaks(), [0.9]);
  assert.ok(300 < 440, "lower than the lowest tone of the other cues");
});

test("a beep holds its peak until its last 20 ms (it used to fade from the start)", () => {
  reset();
  sounds.playSuccess();
  for (const [i, g] of gains().entries()) {
    const end = g.ramps[1][1];
    const hold = g.set.find(([v]) => v === 0.9);
    assert.ok(hold && Math.abs(hold[1] - (end - 0.02)) < 1e-9, `blip ${i}`);
  }
});

test("every cue starts 30 ms after it is scheduled, later blips keep their own offsets", () => {
  reset();
  sounds.playSuccess();
  const starts = oscs().map((o) => o.startAt as number);
  assert.ok(Math.abs(starts[0] - 100.03) < 1e-9);
  assert.ok(Math.abs(starts[1] - 100.12) < 1e-9);
});

test("blips of one cue never overlap, so the louder gain cannot clip", () => {
  reset();
  sounds.playMarkedButOwes();
  const s = oscs().map((o) => o.startAt as number);
  const ends = gains().map((n) => n.ramps[1][1]);
  for (let i = 1; i < s.length; i++) assert.ok(ends[i - 1] <= s[i] + 1e-9, `blip ${i} starts after blip ${i - 1} ended`);
});

test("a suspended context is resumed FIRST and the clock is read again afterwards (a stopped clock would bank every blip in the past)", async () => {
  reset();
  state = "suspended";
  advanceOnResume = 7;
  sounds.playSuccess();
  assert.equal(oscs().length, 0, "nothing is scheduled against the frozen clock");
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(resumeCalls, 1);
  assert.ok(Math.abs((oscs()[0].startAt ?? 0) - (107 + 0.03)) < 1e-9, "measured from the clock after the resume");
});

test("sound is unlocked on the END of a touch as well as on its start, from the moment the file is loaded", () => {
  for (const e of ["pointerup", "touchend", "click", "pointerdown", "touchstart", "keydown"]) assert.ok((listeners.get(e) ?? 0) >= 1, `${e} listener`);
  assert.deepEqual([...sounds.UNLOCK_EVENTS].sort(), ["click", "keydown", "pointerdown", "pointerup", "touchend", "touchstart"]);
});

test("the screen plays the tick once, at the top of tap(), after the 'a question is open' guard and before anything is queued", () => {
  const src = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "attendance", "attendance-screen.tsx"), "utf8");
  const i = src.indexOf("const tap = useCallback(");
  assert.ok(i > 0);
  const body = src.slice(i, src.indexOf("[drain]", i));
  const guard = body.indexOf("if (blocked.current) return;");
  const heard = body.indexOf("playHeard()");
  const queue = body.indexOf("queue.current.push");
  assert.ok(guard >= 0 && guard < heard && heard < queue, "guard, then tick, then queue");
  assert.equal((src.match(/playHeard\(\)/g) ?? []).length, 1, "one call in the screen");
});

test("this change stays out of Payment, server actions and the offline code", () => {
  const src = readFileSync(path.join(process.cwd(), "src", "app", "(app)", "attendance", "sounds.ts"), "utf8");
  assert.ok(!/from "@\/|from "\.\.|fetch\(|indexedDB|"use server"/.test(src), "sounds.ts imports nothing and calls nothing but Web Audio");
});
