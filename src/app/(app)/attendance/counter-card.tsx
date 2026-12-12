"use client";

import { AlertTriangle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { to12Hour } from "@/lib/colombo-time";
import type { Candidate } from "@/lib/attendance-match";

import type { ClassFacts, ScanResult } from "./actions";
import { FactLines, StatusBand, statusOfArrears, TierChip, TONE, toneOfStatus, useClassFacts } from "./class-facts-view";
import { PaymentChip, StudentFace } from "./result-panel";

/**
 * The counter's one blocking question.
 *
 * Everything that REPORTS something lives in `result-panel.tsx`; this file is
 * only the card that asks. The confirmation card that used to live here was
 * replaced by that panel — one place where a result is drawn, not two.
 */
/**
 * The blocking card: two or more classes are open, so the counter refuses to
 * guess. This is the wrong-class guard — the one place the stream stops. It
 * renders below the reader box rather than inside it, because it is a question
 * with its own buttons and the box above it is showing "Reader OFF".
 */
export function ChoiceCard({
  result,
  pending,
  loadClassFacts,
  onChoose,
  onCancel,
}: {
  result: Extract<ScanResult, { status: "choose" | "confirm" }>;
  pending: boolean;
  /** Each class's own payment status, last payment and last attendance (null offline: the cards stay neutral). */
  loadClassFacts: ((input: { studentId: number; courseIds: number[]; withAmount?: boolean }) => Promise<ClassFacts>) | null;
  onChoose: (candidate: Candidate) => void;
  onCancel: () => void;
}) {
  const candidates = result.status === "choose" ? result.candidates : [result.candidate];
  const isConfirm = result.status === "confirm";
  // One round trip for every class on offer. Keyed by the parent on the tap, so a new student starts fresh (rule 17).
  const { facts, failed } = useClassFacts(loadClassFacts, result.student.id, candidates.map((c) => c.courseId), false);

  return (
    <div data-counter-popup className="border-primary bg-muted space-y-3 rounded-xl border-2 p-4">
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-5 shrink-0" aria-hidden />
        {isConfirm ? "Additional class — confirm" : "Which class?"}
      </p>

      <div className="flex items-center gap-3">
        <StudentFace
          photoUrl={result.student.photoUrl}
          name={result.student.name}
          cardNumber={result.student.cardNumber}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg leading-tight font-semibold">{result.student.name}</p>
          <p className="text-muted-foreground truncate font-mono text-xs">
            {result.student.cardNumber ?? "no card number"}
          </p>
          <div className="mt-1">
            <PaymentChip arrears={result.arrears} />
          </div>
        </div>
      </div>

      <p className="text-sm">
        {isConfirm
          ? "This is a one-off extra class. Confirm before recording."
          : "Two or more classes are open — pick the right one. Nothing is recorded until you do."}
      </p>

      <ul className="space-y-2">
        {candidates.map((c) => {
          const fact = facts?.facts.find((f) => f.courseId === c.courseId) ?? null;
          const status = fact ? fact.status : failed ? statusOfArrears(result.arrears) : null;
          const tone = status ? TONE[toneOfStatus(status)] : TONE.neutral;
          return (
            <li key={c.key}>
              <button
                type="button"
                disabled={pending || Boolean(c.markedAt)}
                onClick={() => onChoose(c)}
                className={`${tone.box} flex w-full flex-col gap-2 rounded-lg border-2 p-3 text-left transition-colors disabled:opacity-60`}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-lg leading-tight font-bold break-words">{c.course}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Badge variant={c.kind === "additional" ? "default" : "secondary"}>{c.kind === "additional" ? "Additional" : "Regular"}</Badge>
                    {c.markedAt && <Badge variant="outline">Marked</Badge>}
                  </span>
                </span>
                <span className="text-muted-foreground text-xs">
                  {c.teacher} · {to12Hour(c.startTime)}–{to12Hour(c.endTime)}
                </span>
                <StatusBand status={status} month={facts?.month ?? null} owed={fact?.owed} state={failed ? "offline" : "loading"} />
                {fact && (
                  <>
                    <TierChip tier={fact.tier} />
                    <FactLines fact={fact} />
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <Button variant="outline" className="w-full" onClick={onCancel} disabled={pending}>
        Skip this student
      </Button>
    </div>
  );
}
