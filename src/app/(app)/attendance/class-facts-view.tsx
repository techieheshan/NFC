"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, CloudOff, CreditCard, Info, Loader2 } from "lucide-react";

import type { ArrearsBadge } from "@/lib/attendance-match";

import type { ClassFact, ClassFacts } from "./actions";

/**
 * The counter's payment colours, in ONE place. One colour set everywhere on the counter:
 *   green  = paid / marked        orange = not paid         blue = free / already marked / not open yet / info
 *   red    = ONLY a refusal or an error
 * Every state also carries an icon and a word (never colour alone). Solid Tailwind palette colours only (no opacity
 * modifiers on theme colours: Chrome 102 would paint them opaque).
 */
export type Tone = "green" | "orange" | "blue" | "red" | "neutral";

export const TONE: Record<Tone, { box: string; band: string; text: string }> = {
  green: { box: "border-emerald-600 bg-emerald-50", band: "bg-emerald-700 text-white", text: "text-emerald-900" },
  orange: { box: "border-orange-600 bg-orange-50", band: "bg-orange-700 text-white", text: "text-orange-950" },
  blue: { box: "border-blue-600 bg-blue-50", band: "bg-blue-700 text-white", text: "text-blue-950" },
  red: { box: "border-red-600 bg-red-50", band: "bg-red-700 text-white", text: "text-red-950" },
  neutral: { box: "border-primary-line bg-muted", band: "bg-secondary text-secondary-foreground", text: "text-foreground" },
};

export type PayStatus = ClassFact["status"];
export const toneOfStatus = (s: PayStatus): Tone => (s === "paid" ? "green" : s === "owes" ? "orange" : "blue");

/** The existing student-level verdict (studentArrears), used only while a class's own facts are not there (or failed). */
export const statusOfArrears = (a: ArrearsBadge): PayStatus => (a.status === "green" ? "paid" : a.status === "grey" ? "free" : "owes");

/** Facts for some classes of one student, fetched once. Keyed by the caller on student + classes (rule 17). */
export function useClassFacts(
  load: ((input: { studentId: number; courseIds: number[]; withAmount?: boolean }) => Promise<ClassFacts>) | null,
  studentId: number,
  courseIds: number[],
  withAmount: boolean,
): { facts: ClassFacts | null; failed: boolean } {
  const [state, setState] = useState<{ facts: ClassFacts | null; failed: boolean }>({ facts: null, failed: false });
  const key = courseIds.join(",");
  useEffect(() => {
    if (!load) return;
    let live = true;
    load({ studentId, courseIds: key.split(",").map(Number), withAmount })
      .then((facts) => live && setState({ facts, failed: false }))
      .catch(() => live && setState({ facts: null, failed: true }));
    return () => {
      live = false;
    };
  }, [load, studentId, key, withAmount]);
  return state;
}

/** 2500 -> "2,500.00": a server string made readable, never arithmetic. */
export function readable(amount: string): string {
  const [whole, frac] = amount.split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${(frac ?? "00").padEnd(2, "0")}`;
}

const BAND_WORD: Record<PayStatus, { word: string; icon: typeof CheckCircle2 }> = {
  paid: { word: "PAID", icon: CheckCircle2 },
  owes: { word: "NOT PAID", icon: CreditCard },
  free: { word: "FREE · NO FEE", icon: Info },
};

/** The whole-width status band: "PAID · DEC", "NOT PAID · DEC", "FREE · NO FEE", or a placeholder. */
export function StatusBand({
  status,
  month,
  owed,
  state,
  compact = false,
}: {
  compact?: boolean;
  status: PayStatus | null;
  month: string | null;
  owed?: string | null;
  state?: "loading" | "offline" | "failed";
}) {
  if (!status) {
    const Icon = state === "offline" ? CloudOff : state === "failed" ? AlertTriangle : Loader2;
    const word = state === "offline" ? "Check payment when online" : state === "failed" ? "Payment status not available" : "Checking payment…";
    return (
      <div role="status" className={`${TONE.neutral.band} flex min-h-12 items-center gap-2 rounded-lg px-3 py-2 text-base font-bold`}>
        <Icon className={`size-5 shrink-0 ${state === "loading" || !state ? "animate-spin" : ""}`} aria-hidden />
        {word}
      </div>
    );
  }
  const w = BAND_WORD[status];
  const tone = TONE[toneOfStatus(status)];
  // A class that owes names the months it owes (NOV–DEC), not the current month: it may well be paid for this one.
  const owedWords = status === "owes" && owed ? owed.split(", ").map((x) => x.slice(0, 3).toUpperCase()) : [];
  const word =
    owedWords.length > 0
      ? owedWords[0] === owedWords[owedWords.length - 1]
        ? owedWords[0]
        : `${owedWords[0]}–${owedWords[owedWords.length - 1]}`
      : month;
  return (
    <div role="status" className={`${tone.band} rounded-lg px-3 py-2`}>
      <p className="flex items-center gap-2 text-lg leading-tight font-extrabold tracking-wide">
        <w.icon className="size-6 shrink-0" aria-hidden />
        {w.word}
        {status !== "free" && word ? ` · ${word}` : ""}
      </p>
      {status === "owes" && owed && !compact && <p className="mt-0.5 text-xs font-medium">Owes: {owed}</p>}
    </div>
  );
}

const TIER_CHIP: Record<string, string> = {
  FULL: "bg-secondary text-primary",
  HALF: "bg-amber-100 text-amber-950",
  QUARTER: "bg-teal-100 text-teal-950",
  FREE: "bg-blue-100 text-blue-950",
};

/** The fee tier by its real name (Full / Half / 25% / Free). */
export function TierChip({ tier }: { tier: { code: string; label: string } | null }) {
  if (!tier) return null;
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold ${TIER_CHIP[tier.code.toUpperCase()] ?? "bg-muted text-foreground"}`}>
      {tier.label}
    </span>
  );
}

/** "Last payment" and "Last attended" for one class, in words. */
export function FactLines({ fact, compact = false }: { fact: ClassFact; compact?: boolean }) {
  const p = fact.lastPayment;
  return (
    <div className={`space-y-0.5 leading-snug ${compact ? "text-[13px]" : "text-sm"}`}>
      <p>
        <span className="font-semibold">Last payment: </span>
        {p ? (
          <>
            {p.day} · {p.time}, for {p.forMonth}, {p.tier ?? "—"}
            {p.mode === "HALF" ? " (half month)" : p.mode === "NO_CHARGE" ? " (no charge)" : ""}
            {p.mode === "NO_CHARGE" ? "" : `, ${readable(p.amount)}`}
          </>
        ) : (
          "No payment yet"
        )}
      </p>
      <p>
        <span className="font-semibold">Last attended: </span>
        {fact.lastAttended ? fact.lastAttended.day : "First class"}
        {" · "}
        {fact.monthCount} {fact.monthCount === 1 ? "class" : "classes"} this month
      </p>
    </div>
  );
}
