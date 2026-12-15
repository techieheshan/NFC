/**
 * Three distinct cues, synthesised with Web Audio — no asset files to download
 * on a terminal that may be on a slow connection.
 *
 * Two rules the counter depends on, both learned the hard way:
 *
 * 1. A browser starts an AudioContext `suspended` unless it is created during
 *    a real user gesture, and `resume()` outside one is ignored. An NFC
 *    `reading` event is NOT a user gesture, so a screen that arms the reader on
 *    entry and never gets a touch can tap cards all day in silence. That is why
 *    `primeAudio` is wired to a listener on the DOCUMENT — the first thing
 *    staff touch is often the menu or the header, not this screen's own box.
 *
 * 2. A suspended context's `currentTime` is FROZEN. Scheduling at
 *    `currentTime + offset` while suspended puts every blip in the past, and
 *    they all fire at once the moment it resumes — one burst of noise for a
 *    queue of students. So `play` never schedules against a frozen clock: it
 *    resumes first and reads the clock again afterwards.
 *
 * Loudness and timing (counter sound fix, from complaints at the counter that the sound is faint and late):
 *
 * - `playHeard` is a very short tick played the instant a card is read, BEFORE the server is asked. The outcome tone cannot come sooner than the
 *   answer (about ten database steps), so the tick is what tells staff "the card was taken" without waiting for it.
 * - A beep HOLDS its peak until its last 20 ms. It used to fade from the start, so most of each beep was close to silent.
 * - Peaks are 0.9 and the wave is square (sawtooth for reject): a square wave carries far more energy than a sine at the same peak, and its
 *   upper harmonics are where a small speaker and the ear are strongest. The tones are played one after another, never on top of each other,
 *   so they cannot clip.
 * - The reject buzz is 300 Hz: 160 Hz is below what a small terminal speaker can reproduce at all.
 * - Every cue starts 30 ms after it is scheduled, because a speaker that has just been woken swallows the first few milliseconds.
 * - The unlock also listens for the END of a touch (`touchend`, `pointerup`, `click`): on Chrome for Android only the end of a touch counts as
 *   "user activation", so unlocking on `pointerdown` / `touchstart` alone made the first touch after opening the page do nothing.
 * - The app cannot raise the DEVICE's media volume: that has to be turned up on the terminal itself.
 */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    ctx ??= new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

/**
 * Call from a real user gesture — a touch, a click — so the context is unlocked
 * before the first card lands. Safe to call on every tap: creating the context
 * is once-only and `resume()` on a running context is a no-op.
 */
export function primeAudio(): void {
  const ac = audio();
  if (ac && ac.state !== "running") void ac.resume().catch(() => {});
}

/** The events that unlock sound. The end of a touch is the one Chrome for Android accepts as a user gesture; the start events are kept as well. */
export const UNLOCK_EVENTS = ["pointerdown", "pointerup", "touchstart", "touchend", "click", "keydown"] as const;

/**
 * Listens for the first gesture on the page and unlocks sound, from the moment this file is loaded (the counter does not have to be told to).
 * It removes itself once the context is running; the counter screen keeps its own listeners for the case where Android puts the context back
 * to sleep.
 */
function unlockOnFirstGesture(): void {
  if (typeof document === "undefined") return;
  const onGesture = () => {
    primeAudio();
    if (ctx && ctx.state === "running") for (const e of UNLOCK_EVENTS) document.removeEventListener(e, onGesture, true);
  };
  for (const e of UNLOCK_EVENTS) document.addEventListener(e, onGesture, { capture: true, passive: true });
}
unlockOnFirstGesture();

/** Silence before the first note, so a speaker that was asleep does not swallow it. Seconds. */
export const LEAD_S = 0.03;

/** Peak gain of the outcome tones and of the reject buzz (see the comment at the top for why). */
export const TONE_PEAK = 0.9;
export const REJECT_PEAK = 0.9;
export const HEARD_PEAK = 0.9;
/** How long the fade at the end of a beep lasts (so it does not click). Seconds. */
export const RELEASE_S = 0.02;

type Blip = { freq: number; start: number; duration: number; type?: OscillatorType };

function play(blips: Blip[], gainPeak = TONE_PEAK) {
  const ac = audio();
  if (!ac) return;

  if (ac.state !== "running") {
    // Resume FIRST, then schedule against the clock as it is once it is
    // running. Without this the offsets are measured from a stopped clock.
    void ac
      .resume()
      .then(() => schedule(ac, blips, gainPeak))
      .catch(() => {});
    return;
  }

  schedule(ac, blips, gainPeak);
}

function schedule(ac: AudioContext, blips: Blip[], gainPeak: number) {
  for (const b of blips) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = b.type ?? "square";
    osc.frequency.value = b.freq;

    const t0 = ac.currentTime + LEAD_S + b.start;
    // Ramped rather than switched, so it doesn't click on cheap speakers.
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
    gain.gain.setValueAtTime(gainPeak, t0 + b.duration - RELEASE_S); // hold, then fade only at the very end
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + b.duration);

    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + b.duration + 0.02);
  }
}

/** Card read — a 40 ms tick, played at once, before the server answers. Not an outcome: the outcome tone and word follow. */
export const playHeard = () => play([{ freq: 1800, start: 0, duration: 0.04 }], HEARD_PEAK);

/** Fresh mark — short rising two-tone, unmistakably "done". */
export const playSuccess = () =>
  play([
    { freq: 880, start: 0, duration: 0.09 },
    { freq: 1320, start: 0.09, duration: 0.14 },
  ]);

/** Already marked — flat double blip at one pitch, clearly not the success cue. */
export const playAlreadyMarked = () =>
  play([
    { freq: 660, start: 0, duration: 0.08 },
    { freq: 660, start: 0.14, duration: 0.08 },
  ]);

/** Rejected — low buzz, obviously wrong even in a noisy corridor. */
export const playReject = () =>
  play([{ freq: 300, start: 0, duration: 0.32, type: "sawtooth" }], REJECT_PEAK);

/**
 * Marked, but the student owes — success followed by a low tail, so staff hear
 * "yes, and look up" without stopping the queue. Deliberately starts like
 * `playSuccess` so a busy counter still hears the mark land.
 */
export const playMarkedButOwes = () =>
  play([
    { freq: 880, start: 0, duration: 0.09 },
    { freq: 1320, start: 0.09, duration: 0.1 },
    { freq: 440, start: 0.24, duration: 0.22 },
  ]);

/** Needs a choice — insistent triple, the only cue that means "stop and click". */
export const playNeedsChoice = () =>
  play([
    { freq: 1046, start: 0, duration: 0.07 },
    { freq: 1046, start: 0.12, duration: 0.07 },
    { freq: 1046, start: 0.24, duration: 0.07 },
  ]);

/** Payment taken — a longer rising chime, distinct from a plain mark. */
export const playPaymentSuccess = () =>
  play([
    { freq: 660, start: 0, duration: 0.1 },
    { freq: 880, start: 0.1, duration: 0.1 },
    { freq: 1320, start: 0.2, duration: 0.26 },
  ]);
