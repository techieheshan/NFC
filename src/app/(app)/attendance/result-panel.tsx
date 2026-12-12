"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudOff,
  CreditCard,
  Info,
  Loader2,
  Undo2,
  UserRound,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { to12Hour } from "@/lib/colombo-time";
import type { ArrearsBadge, Candidate } from "@/lib/attendance-match";

import type { ClassFacts, ScanResult } from "./actions";
import { FactLines, readable, StatusBand, statusOfArrears, TierChip, TONE, toneOfStatus, useClassFacts, type Tone } from "./class-facts-view";

/**
 * What one tap shows.
 *
 * ONE panel, in one place, replaced by the next tap — never a list, never a
 * trail, and it must not make the terminal scroll. It takes the place of the
 * three big buttons while it is up; the reader strip at its top keeps saying
 * "listening", so staff can see the reader is still live without looking
 * anywhere else.
 *
 * Nothing here decides anything. The class comes from `attendance-match.ts`,
 * the payment verdict from `studentArrears` (passed through untouched as
 * `arrears`), the money from `takePayment`. This file is presentation.
 */

/* --------------------------------------------------------------------------
   C. The payment chip — one chip, three states, from the existing verdict.

   `studentArrears` already answers "owed up to and including this billing
   month?" and returns green / red / darkred / grey. That verdict is reused
   verbatim: no second rule, no recount here. Each state carries an ICON and a
   WORD as well as the colour, so it is never colour alone.
   -------------------------------------------------------------------------- */
const PAYMENT: Record<
  ArrearsBadge["status"],
  { chip: string; word: string; icon: typeof CheckCircle2 }
> = {
  green: { chip: "bg-emerald-600 text-white", word: "Paid", icon: CheckCircle2 },
  red: { chip: "bg-orange-500 text-white", word: "Not paid", icon: CreditCard },
  darkred: { chip: "bg-red-900 text-white", word: "Overdue", icon: AlertTriangle },
  grey: { chip: "bg-neutral-500 text-white", word: "Free tier", icon: CheckCircle2 },
};

export function PaymentChip({
  arrears,
  size = "md",
}: {
  arrears: ArrearsBadge;
  size?: "md" | "sm";
}) {
  const p = PAYMENT[arrears.status];
  const owes = arrears.status === "red" || arrears.status === "darkred";
  const Icon = p.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-bold tracking-wide ${p.chip} ${
        size === "sm" ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-1 text-xs"
      }`}
    >
      <Icon className={size === "sm" ? "size-3" : "size-3.5"} aria-hidden />
      {p.word}
      {owes ? ` · ${arrears.label}` : ""}
    </span>
  );
}

export function StudentFace({
  photoUrl,
  name,
  cardNumber,
  size = "md",
}: {
  photoUrl: string | null;
  name: string;
  cardNumber: string | null;
  size?: "md" | "lg" | "verify" | "counter";
}) {
  // "verify" is the size a mark uses. The system cannot detect a sibling
  // tapping their brother's card — only a person looking at the face can — so
  // on the panel that reports a mark the photo is the biggest thing in the box.
  const box = size === "counter" ? "h-[140px] w-28" : size === "verify" ? "size-20" : size === "lg" ? "size-16" : "size-12";
  return (
    <span className={`bg-muted ${box} shrink-0 overflow-hidden rounded-xl border`}>
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" className="size-full object-cover" />
      ) : (
        /* Photos are never cached offline, so this fallback is the normal
           offline appearance, not an error state. */
        <span className="text-muted-foreground grid size-full place-items-center text-center leading-none">
          <span className="max-w-full">
            <UserRound className={`mx-auto ${size === "counter" ? "size-12" : size === "verify" ? "size-7" : "size-5"}`} aria-hidden />
            {/*
              The last 4 digits, not the full "0186-0009-0009" — a 14-character
              number has nowhere to go in a ~48px circle but onto three cramped
              lines. `whitespace-nowrap` + `truncate` is the backstop; the real
              fix is showing less, which also matches how staff already read a
              card number elsewhere (the last few digits are the only part that
              changes).
            */}
            <span className="mt-0.5 block max-w-full truncate px-0.5 text-[9px] whitespace-nowrap">
              {cardNumber ? cardNumber.slice(-4) : name.slice(0, 8)}
            </span>
          </span>
        </span>
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

export type Outcome = {
  icon: typeof CheckCircle2;
  title: string;
  tone: string;
  tint: string;
};

export function outcomeOf(result: ScanResult): Outcome {
  switch (result.status) {
    case "marked":
      return { icon: CheckCircle2, title: "Marked present", tone: "text-emerald-900", tint: "" };
    case "queued":
      return { icon: CloudOff, title: "Marked — queued", tone: "text-emerald-900", tint: `${TONE.green.box}` };
    case "already":
      return { icon: Info, title: "Already marked", tone: TONE.blue.text, tint: `${TONE.blue.box}` };
    case "outside":
      return { icon: Clock, title: "Not open yet / already closed", tone: TONE.blue.text, tint: `${TONE.blue.box}` };
    case "no-class":
      return { icon: XCircle, title: "No class open right now", tone: TONE.red.text, tint: `${TONE.red.box}` };
    default:
      return { icon: XCircle, title: "Can't mark this", tone: TONE.red.text, tint: `${TONE.red.box}` };
  }
}

/**
 * D. An unrecognised card.
 *
 * Short, red-tinted, no button: it auto-hides like any other result and the
 * reader keeps running, so one stranger's card does not stop the queue. The
 * reject tone is what makes staff look up — see `playReject`.
 */
export function UnknownCardPanel({ durationMs }: { durationMs: number }) {
  return (
    <div
      data-counter-popup
      className="space-y-2 rounded-xl border-2 border-red-300 bg-red-50 p-4 text-left print:hidden"
    >
      <p className="flex items-center gap-2 font-semibold text-red-900">
        <XCircle className="size-6 shrink-0" aria-hidden />
        Card not registered
      </p>
      <p className="text-sm text-red-900/80">Register it, or use Search.</p>
      <Countdown durationMs={durationMs} />
    </div>
  );
}

export function OfflineBlockedPanel({
  message,
  durationMs,
}: {
  message: string;
  durationMs: number;
}) {
  return (
    <div
      data-counter-popup
      className="space-y-2 rounded-xl border-2 border-red-300 bg-red-50 p-4 text-left print:hidden"
    >
      <p className="flex items-center gap-2 font-semibold text-red-900">
        <CloudOff className="size-6 shrink-0" aria-hidden />
        Can&apos;t mark offline yet
      </p>
      <p className="text-sm text-red-900/80">{message}</p>
      <Countdown durationMs={durationMs} />
    </div>
  );
}

/**
 * The moment between a tap and its answer.
 *
 * For a search pick we already know who it is, so their face and name go up at
 * once — staff see the right student being marked instead of an unchanged
 * screen. For a card tap the card still has to be looked up, so it says that.
 * The result panel replaces this as soon as the server answers.
 */
export function PendingPanel({
  who,
}: {
  who: { name: string; photoUrl: string | null; cardNumber: string | null; school: string | null } | null;
}) {
  return (
    <div
      data-counter-pending
      aria-live="polite"
      className="border-primary-line bg-muted space-y-3 rounded-xl border-2 p-3 text-left print:hidden"
    >
      <p className="text-primary flex items-center gap-2 leading-tight font-semibold">
        <Loader2 className="size-5 shrink-0 animate-spin" aria-hidden />
        {who ? "Marking attendance…" : "Reading card…"}
      </p>
      {who && (
        <div className="flex items-start gap-3">
          <StudentFace
            photoUrl={who.photoUrl}
            name={who.name}
            cardNumber={who.cardNumber}
            size="verify"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-lg leading-tight font-semibold">{who.name}</p>
            <p className="text-muted-foreground truncate font-mono text-xs">
              {who.cardNumber ?? "no card number"}
            </p>
            {who.school && (
              <p className="text-muted-foreground truncate text-xs">{who.school}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** A thin bar, not a number: it says "this is about to go" without being read. */
function Countdown({ durationMs }: { durationMs: number }) {
  return (
    <div className="bg-border h-1 overflow-hidden rounded-full" aria-hidden>
      <div
        className="xenon-countdown bg-muted-foreground opacity-50 h-full w-full origin-left"
        style={{ animationDuration: `${durationMs}ms` }}
      />
    </div>
  );
}

export type ResultPanelProps = {
  /** A student result: marked, queued, already, no-class or outside. */
  result: Extract<
    ScanResult,
    { status: "marked" | "queued" | "already" | "no-class" | "outside" }
  >;
  canPay: boolean;
  durationMs: number;
  onPay: (studentId: number, name: string) => void;
  onClose: () => void;
  /** Only offered for a mark made moments ago, and only while it is showing. */
  onUndo?: (attendanceId: number) => void;
  undoing?: boolean;
  /** The class's own payment status, last payment and last attendance. Null offline. */
  loadClassFacts: ((input: { studentId: number; courseIds: number[]; withAmount?: boolean }) => Promise<ClassFacts>) | null;
};

/**
 * The result of one tap (board 33). Reading order, top to bottom, with no scrolling at 360 px:
 * the outcome line, the status band (PAID / NOT PAID / FREE, the whole tile takes its colour), the big photo with
 * name, card, school and tier, the class being attended, the last payment and last attendance for THAT class, then
 * the buttons. Nothing here decides anything: the verdict is `studentArrears`'s, the price is the server's own string.
 */
export function ResultPanel({ result, canPay, durationMs, onPay, onClose, onUndo, undoing, loadClassFacts }: ResultPanelProps) {
  const { student, arrears } = result;
  const o = outcomeOf(result);

  const candidate: Candidate | null =
    result.status === "marked"
      ? result.mark.candidate
      : result.status === "queued" || result.status === "already"
        ? result.candidate
        : null;
  const at =
    result.status === "marked" ? result.mark.at : result.status === "queued" || result.status === "already" ? result.at : null;
  const attendanceId = result.status === "marked" ? result.mark.attendanceId : null;

  // Offline (queued) never asks the server: payment cannot be known from here.
  const offline = result.status === "queued";
  const wantsFacts = candidate !== null && !offline;

  return (
    <FactsPanel
      key={`${student.id}:${candidate?.courseId ?? "none"}`}
      result={result}
      candidate={candidate}
      at={at}
      attendanceId={attendanceId}
      outcome={o}
      offline={offline}
      wantsFacts={wantsFacts}
      canPay={canPay}
      durationMs={durationMs}
      onPay={onPay}
      onClose={onClose}
      onUndo={onUndo}
      undoing={undoing}
      load={loadClassFacts}
      arrears={arrears}
    />
  );
}

function FactsPanel(props: Omit<PanelViewProps, "facts" | "failed"> & { load: ResultPanelProps["loadClassFacts"] }) {
  const { load, wantsFacts, result, candidate, ...rest } = props;
  const { facts, failed } = useClassFacts(wantsFacts ? load : null, result.student.id, [candidate?.courseId ?? 0], true);
  return <PanelView {...rest} result={result} candidate={candidate} wantsFacts={wantsFacts} facts={facts} failed={failed} />;
}

export type PanelViewProps = {
  result: ResultPanelProps["result"];
  candidate: Candidate | null;
  at: string | null;
  attendanceId: number | null;
  outcome: Outcome;
  offline: boolean;
  wantsFacts: boolean;
  canPay: boolean;
  durationMs: number;
  onPay: ResultPanelProps["onPay"];
  onClose: () => void;
  onUndo?: ResultPanelProps["onUndo"];
  undoing?: boolean;
  arrears: ArrearsBadge;
  facts: ClassFacts | null;
  failed: boolean;
};

/** The drawn panel, with its facts handed in (so every state can be rendered and tested without a server). */
export function PanelView({
  result, candidate, at, attendanceId, outcome: o, offline, wantsFacts, canPay, durationMs, onPay, onClose, onUndo, undoing, arrears, facts, failed,
}: PanelViewProps) {
  const { student } = result;
  const fact = facts?.facts[0] ?? null;

  // The class's own status once known; the existing student-level verdict if the facts failed; a placeholder meanwhile.
  const status = offline ? null : fact ? fact.status : failed || !wantsFacts ? statusOfArrears(arrears) : null;
  const bandState = offline ? "offline" : status ? undefined : "loading";

  // Panel colour: a MARK takes the payment colour; every other outcome keeps its own meaning (blue info, red refusal).
  const tone: Tone | null = result.status === "marked" ? (status ? toneOfStatus(status) : "neutral") : null;
  const box = tone ? TONE[tone].box : o.tint;

  const owes = status === "owes";
  const price = fact?.amount ?? null;

  return (
    <div data-counter-popup className={`space-y-2.5 rounded-xl border-2 p-3 text-left print:hidden ${box}`}>
      <div className={`flex items-center justify-between gap-2 ${o.tone}`}>
        <p className="flex items-center gap-2 leading-tight font-semibold">
          <o.icon className="size-5 shrink-0" aria-hidden />
          {o.title}
        </p>
        {at && <span className="shrink-0 text-sm font-medium tabular-nums">{to12Hour(at)}</span>}
      </div>

      <StatusBand status={status} month={facts?.month ?? null} owed={fact?.owed} state={bandState} />

      <div className="flex items-start gap-3">
        <StudentFace photoUrl={student.photoUrl} name={student.name} cardNumber={student.cardNumber} size="counter" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-1">
            <p className="text-[22px] leading-tight font-bold break-words">{student.name}</p>
            <Button asChild size="icon-sm" variant="ghost" className="-mt-1 -mr-1 shrink-0" title="Open student profile">
              <Link href={`/students/${student.id}`} target="_blank">
                <Info className="size-4" aria-hidden />
                <span className="sr-only">Open {student.name}&apos;s profile</span>
              </Link>
            </Button>
          </div>
          <p className="text-muted-foreground font-mono text-xs break-all">{student.cardNumber ?? "no card number"}</p>
          {student.school && <p className="text-muted-foreground text-xs break-words">{student.school}</p>}
          <div className="pt-0.5">
            <TierChip tier={fact?.tier ?? null} />
          </div>
        </div>
      </div>

      {candidate ? (
        <div>
          <p className="text-xl leading-tight font-bold break-words">{candidate.course}</p>
          <p className="text-muted-foreground text-xs leading-tight">
            {candidate.teacher} · {to12Hour(candidate.startTime)}–{to12Hour(candidate.endTime)}
          </p>
        </div>
      ) : (
        result.status === "outside" && <p className="text-sm font-medium">{result.message}</p>
      )}

      {fact && <FactLines fact={fact} />}
      {offline && <p className="text-sm">Saved on this device; it syncs when the connection is back.</p>}

      <div className="space-y-2">
        {owes && canPay && (
          <Button className="h-14 w-full gap-2 text-base font-bold" onClick={() => onPay(student.id, student.name)}>
            <CreditCard className="size-5" aria-hidden />
            Take payment{price ? ` · ${readable(price)}` : ""}
          </Button>
        )}
        {owes && !canPay && <p className="text-muted-foreground text-sm">Connect to take payment.</p>}
        <div className="flex gap-2">
          {attendanceId !== null && onUndo && (
            <Button variant="outline" className="h-12 flex-1 gap-1.5" disabled={undoing} onClick={() => onUndo(attendanceId)}>
              <Undo2 className="size-4" aria-hidden />
              {undoing ? "Undoing…" : "Undo attendance"}
            </Button>
          )}
          <Button variant="ghost" className="h-12 flex-1" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      <Countdown durationMs={durationMs} />
    </div>
  );
}
