"use client";

/**
 * Spoken confirmations, layered ON TOP of the tones — never instead of them.
 *
 * A tone tells staff that something happened; at a counter running by ear, the voice tells them WHAT happened without looking up.
 *
 * The words are short sound files that ship with the app (`public/icons/voice/`, a folder the proxy does not gate). They used to come
 * from the browser's `speechSynthesis`, but the institute's counter device has NO speech engine installed, so it never said anything.
 * To change a voice (a person's own, or Sinhala), replace the file and keep its name. Every call is best-effort: nothing here is on
 * the critical path, and a device that cannot play still marks attendance.
 */

export const CLIPS = [
  "marked", "marked-paid", "marked-not-paid", "already-marked", "unknown-card", "no-class", "choose-class",
  "too-early", "class-closed", "paid", "not-paid", "payment-done", "registered",
] as const;
export type Clip = (typeof CLIPS)[number];

export const clipUrl = (clip: Clip) => `/icons/voice/${clip}.mp3`;

/** The words start after the beeps, which would otherwise drown them. Milliseconds. */
export const AFTER_TONE_MS = 450;

let enabled = true;
/** The clip scheduled by the most recent `say`, so a newer one cancels it. */
let pending: number | null = null;
const loaded = new Map<Clip, HTMLAudioElement>();

function player(clip: Clip): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof window.Audio !== "function") return null;
  let audio = loaded.get(clip);
  if (!audio) {
    audio = new window.Audio(clipUrl(clip));
    audio.preload = "auto"; // fetched when the screen opens, so it is there if the network drops later
    loaded.set(clip, audio);
  }
  return audio;
}

/** Set once from the Settings toggle when the screen mounts. */
export function setVoiceEnabled(on: boolean): void {
  enabled = on;
  if (!on) return;
  try {
    for (const clip of CLIPS) player(clip);
  } catch {
    // no sound files is not a reason to break the screen
  }
}

/** Say one clip. Silently does nothing when the voice is off or unavailable; never throws and never blocks a flow. */
export function say(clip: Clip): void {
  if (!enabled || typeof window === "undefined") return;
  try {
    // At a fast counter the previous student's words are stale by the time the next card lands.
    if (pending !== null) window.clearTimeout(pending);
    for (const other of loaded.values()) other.pause();
    pending = window.setTimeout(() => {
      pending = null;
      const audio = player(clip);
      if (!audio) return;
      audio.currentTime = 0;
      void audio.play()?.catch(() => {});
    }, AFTER_TONE_MS);
  } catch {
    // A device that refuses to speak still marks attendance.
  }
}

/** What to say for a fresh mark. A free-tier or unknown student ("grey") is neither paid nor unpaid. */
export const markedClip = (arrears: "green" | "red" | "darkred" | "grey"): Clip =>
  arrears === "green" ? "marked-paid" : arrears === "grey" ? "marked" : "marked-not-paid";

/** "Too early" or "closed", from the words `outsideMessage` wrote; anything else is "No class now". */
export const outsideClip = (message: string): Clip =>
  message.includes("attendance opens at") ? "too-early" : message.includes("attendance closed at") ? "class-closed" : "no-class";

/** After a card tap on Payment: paid, not paid, or nothing (only free classes, or no class at all). */
export const payClip = (courses: { free: boolean; cardMonth: unknown }[]): Clip | null => {
  const paying = courses.filter((c) => !c.free);
  return paying.length === 0 ? null : paying.some((c) => c.cardMonth !== null) ? "not-paid" : "paid";
};

/* The Payment start screen notes a CARD tap; the student screen it opens takes the note once. Search and typing leave no note. */
let tapped: number | null = null;
export const noteCardTap = (studentId: number) => void (tapped = studentId);
export function takeCardTap(studentId: number): boolean {
  const yes = tapped === studentId;
  tapped = null;
  return yes;
}

/** The phrases, in one place so they stay short and consistent. */
export const VOICE = {
  marked: (arrears: "green" | "red" | "darkred" | "grey") => say(markedClip(arrears)),
  alreadyMarked: () => say("already-marked"),
  unknownCard: () => say("unknown-card"),
  noClass: () => say("no-class"),
  outside: (message: string) => say(outsideClip(message)),
  chooseClass: () => say("choose-class"),
  paymentComplete: () => say("payment-done"),
  registered: () => say("registered"),
} as const;
