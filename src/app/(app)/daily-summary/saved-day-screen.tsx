"use client";

import { useReducer, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Pencil, Printer, Save, ShieldCheck, X } from "lucide-react";

import { SelectBox } from "@/components/form-boxes";
import { amountErrorText, formatCents, parseTypedAmount } from "@/lib/cents";
import { MAX_BANK_LINES, computeCashFlow, type BankLine } from "@/lib/cash-flow";
import type { CourseBreakdown } from "@/lib/collection-breakdown";
import type { FigureDiff } from "@/lib/saved-day/diff";
import { changeLogNewestFirst, formatClock, formatWhen } from "@/lib/saved-day/log-rows";
import { overBankedBanner } from "@/lib/saved-day/over-bank";
import type { SavedDayView, SaveOutcome } from "@/lib/saved-day/store";
import {
  checkClearedChip, checkedChip, conflictText, editedChip, liveDiffBanner, NOT_CHECKED_CHIP, NOTHING_CHANGED, RELOAD_BUTTON, savedChip, UPDATING_SCREEN,
} from "@/lib/saved-day/texts";

import { BankSheet } from "./bank-sheet";
import { BankButton, BAR_BUTTON } from "./day-buttons";
import { blockReason as blockReasonFor } from "./block-reason";
import { CheckSheet } from "./check-sheet";
import { Action, DateStrip, DayHeader } from "./day-screen";
import { Banner, Chip, DetailSections, Expander, MoneyFlow, type BankLineView } from "./day-parts";
import { reconcileWarning } from "./extra-lines";
import { LiveDiffSheet } from "./live-diff-sheet";
import { ReconcileNotice } from "./reconcile-notice";
import { SaveSheet } from "./save-sheet";
import { saveDay } from "./saved-actions";
import { signerOptions, type Signer } from "./signer-lists";
import { editSessionReducer, initialEditSession } from "./edit-session";
import type { TypedAction } from "./typed-reducer";

type Refusal = Extract<SaveOutcome, { ok: false }>;

/**
 * The day screen for a SAVED day. Everything on it is the FROZEN version (numbers, deposits, who and when); the live data is only used to
 * tell whether it moved (`liveDiffs`) and what a re-save would give. Any signed-in ADMIN or STAFF may edit (bring-forward, bank lines) or
 * mark it checked; every save is a new version that records its own Done by. The page keys this component on date + version, so a new
 * version remounts it (rule 17): nothing here syncs props into state.
 */
export function SavedDayScreen({
  date, today, dateText, saved, liveDiffs, liveUnreadable, live, doners, admins, noAttendance, breakdown,
}: {
  noAttendance?: number;
  /** The price lines as they stood when this version's figures were taken. */
  breakdown?: CourseBreakdown[];
  date: string;
  today: string;
  dateText: string;
  saved: SavedDayView;
  liveDiffs: FigureDiff[];
  liveUnreadable: boolean;
  /** The live collected and deductions in cents, from the data the page already loaded. */
  live: { collected: number; deductions: number; otherCash?: number; otherBank?: number };
  doners: Signer[];
  admins: Signer[];
}) {
  const router = useRouter();
  const report = saved.snapshot.report;
  const cash = saved.cash;
  const bankLines: BankLineView[] = saved.bank.map((b) => ({ cents: b.cents, time: b.time, slip: b.slip, note: b.note, recordedBy: b.recordedByName }));

  // One edit: whether edit mode is open, what is typed (bring-forward, bank lines) and Done by (required) are ONE pure state machine
  // (edit-session.ts), so Cancel throws all of it away and the next Edit starts from the saved numbers.
  const original = { bf: cash.bringForward > 0 ? (cash.bringForward / 100).toFixed(2) : "", bank: bankLines.map((b) => ({ cents: b.cents, time: b.time, slip: b.slip, note: b.note })) };
  const [session, sessionDispatch] = useReducer(editSessionReducer<Refusal>, undefined, () => initialEditSession<Refusal>(original));
  const { typed, editing, doneById, refusal } = session;
  const dispatch = (action: TypedAction) => sessionDispatch({ type: "typed", action });
  const setDoneById = (id: string) => sessionDispatch({ type: "doneBy", id });
  const [editingBf, setEditingBf] = useState(false);
  const [showZero, setShowZero] = useState(false);
  const [pending, start] = useTransition();
  const [sheet, setSheet] = useState<null | "check" | "diff" | "resave" | "bank">(null);
  // A save, edit, check or re-save went through and the screen has not shown it yet. Every action stays off until it does: the page keys this
  // component on date + version + checked, so the new screen is a fresh mount and this resets by itself. A second tap in between could only
  // be a false conflict or "Already checked".
  const [settled, setSettled] = useState(false);

  const bfText = typed.bfText;
  const bfParsed = bfText.trim() === "" ? ({ ok: true, cents: 0 } as const) : parseTypedAmount(bfText);
  const bfCents = bfParsed.ok ? bfParsed.cents : 0;
  const collected = cash.collected;
  const deductions = cash.deductions;
  const editFlow = computeCashFlow({ bringForward: bfCents, collected, deductions, otherIn: cash.otherCash, bank: typed.bank });
  const viewFlow = { shouldBe: cash.shouldBeInDrawer, bankTotal: cash.bankTotal, left: cash.leftInDrawer, overdrawn: saved.overBankedBy !== null };
  const flow = editing ? { shouldBe: editFlow.shouldBe, bankTotal: editFlow.bankTotal, left: editFlow.left, overdrawn: editFlow.overdrawn } : viewFlow;
  const shownBank: BankLineView[] = editing ? typed.bank : bankLines;

  const send = () => {
    const epoch = session.epoch; // the edit this save belongs to: a Cancel starts a new one
    start(async () => {
      const r = await saveDay({
        date, mode: "edit", baseVersion: saved.version, doneById,
        bringForward: bfText,
        bank: typed.bank.map((l) => ({ time: l.time, amount: (l.cents / 100).toFixed(2), slip: l.slip, note: l.note })),
      });
      if (r.ok) {
        setSettled(true);
        router.refresh();
      } else {
        // controlled: a refusal keeps the choice (rule 14); one that arrives after a Cancel is ignored by the reducer (its epoch is old)
        sessionDispatch({ type: "refused", epoch, refusal: r });
      }
    });
  };

  const liveOtherCash = live.otherCash ?? 0;
  const liveLeft = cash.bringForward + live.collected + liveOtherCash - live.deductions - cash.bankTotal;
  const savedTime = formatClock(saved.savedAt);
  const log = changeLogNewestFirst(saved.log);
  const unreconciled = reconcileWarning(report);
  const docHref = (auto: "print" | "pdf") => `/daily-summary/document?date=${date}&auto=${auto}`;
  const diffBanner = liveDiffBanner(liveDiffs);
  const differs = diffBanner !== null;
  const editBlock = blockReasonFor({ bringForwardOk: bfParsed.ok, overdrawn: flow.overdrawn, needsDoneBy: doneById === "" });
  const cancelEdit = () => {
    sessionDispatch({ type: "cancel" });
    setEditingBf(false);
  };

  return (
    <div className={`mx-auto w-full max-w-[720px] space-y-2.5 ${editing ? "pb-32" : saved.check ? "pb-28" : "pb-44"}`}>
      <DayHeader date={date} />

      <DateStrip date={date} today={today} />

      {/* who saved it and the check, as two quiet lines */}
      <div className="space-y-0.5 text-center text-xs">
        <p>
          <span className="inline-block rounded-full bg-[#D9F2E2] px-3 py-1 font-bold text-[#0E6B37]">
            {savedChip(saved.version, saved.doneBy.name, savedTime)}
            {saved.version >= 2 && ` · ${editedChip(saved.version)}`}
          </span>
        </p>
        {saved.check ? (
          <Chip tone="green">
            <span className="block text-xs">
              {checkedChip(saved.check.checkedByName, saved.check.markedByName)}
              <span className="font-normal"> · {formatWhen(saved.check.checkedAt)}</span>
            </span>
          </Chip>
        ) : (
          <p><span className="inline-block rounded-full bg-[#FFE9CF] px-3 py-1 font-bold text-[#7A3B00]">{saved.checkCleared ? checkClearedChip(saved.checkCleared.by, saved.checkCleared.reason) : NOT_CHECKED_CHIP}</span></p>
        )}
      </div>

      {saved.overBankedBy !== null && <Banner tone="red" role="alert">{overBankedBanner(saved.overBankedBy)}</Banner>}
      {differs && (
        <Banner tone="amber" role="status">
          <p className="font-medium">{diffBanner}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setSheet("diff")} className="border-input bg-background h-11 rounded-md border text-sm font-medium text-foreground">See what changed</button>
            <button type="button" onClick={() => setSheet("resave")} disabled={settled} className="bg-primary text-primary-foreground h-11 rounded-md text-sm font-medium disabled:opacity-50">Re-save with live numbers</button>
          </div>
        </Banner>
      )}
      {liveUnreadable && <Banner tone="amber" role="status">The live numbers could not be read, so this saved day cannot be compared with them.</Banner>}

      <MoneyFlow
        breakdown={breakdown}
        editable={editing}
        bankAction={
          editing ? (
            <BankButton disabled={typed.bank.length >= MAX_BANK_LINES || settled} onClick={() => setSheet("bank")} />
          ) : (
            <>
              <BankButton disabled />
              <p className="text-muted-foreground pt-1 text-center text-xs">Tap Edit first</p>
            </>
          )
        }
        showZero={showZero}
        onToggleZero={() => setShowZero((v) => !v)}
        report={report}
        noAttendance={noAttendance}
        cancelled={saved.snapshot.cancelled}
        otherIn={saved.snapshot.otherIn}
        flow={flow}
        bank={shownBank}
        onRemoveBank={editing ? (i) => dispatch({ type: "bankRemove", index: i }) : undefined}
        bringForward={
          editing ? (
            <>
              {editingBf ? (
                <div className="py-1">
                  <label htmlFor="bf" className="text-muted-foreground block text-sm">Bring-forward</label>
                  <input
                    id="bf" autoFocus inputMode="decimal" autoComplete="off" placeholder="0.00" value={bfText}
                    onChange={(e) => dispatch({ type: "bf", text: e.target.value })}
                    onBlur={() => setEditingBf(false)}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    className="border-input bg-background mt-1 h-12 w-full rounded-md border px-3 text-xl font-semibold tabular-nums"
                    aria-invalid={!bfParsed.ok}
                  />
                </div>
              ) : (
                <button type="button" onClick={() => setEditingBf(true)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
                  <span>
                    <span className="block text-sm font-medium">Bring-forward</span>
                    <span className="text-muted-foreground block text-xs">Opening cash · tap to change</span>
                  </span>
                  <span className="bg-background ml-auto rounded-lg border px-3 py-2 text-lg font-semibold tabular-nums">{formatCents(bfCents)}</span>
                  <Pencil className="size-4 shrink-0 text-[#6b2fb3]" aria-hidden />
                </button>
              )}
              {!bfParsed.ok && <p role="alert" className="text-destructive text-sm">{amountErrorText(bfParsed.reason)}</p>}
            </>
          ) : (
            <div className="flex min-h-11 w-full items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-medium">Bring-forward</span>
                <span className="text-muted-foreground block text-xs">Opening cash</span>
              </span>
              <span className="text-lg font-semibold tabular-nums">{formatCents(cash.bringForward)}</span>
            </div>
          )
        }
      />

      {editing && (
        <section className="space-y-3 rounded-xl border p-4">
          <SelectBox
            label="Done by *" icon="teacher" placeholder="Select who did this…" value={doneById} onChange={setDoneById}
            options={signerOptions(doners, true)}
          />
          {flow.overdrawn && <p role="alert" className="text-destructive text-sm">The bank lines add up to more than the drawer should hold. Remove or correct a line.</p>}
          {refusal && refusal.reason === "conflict" && refusal.current && (
            <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <p>{conflictText(refusal.current.doneByName, formatClock(refusal.current.savedAt), refusal.current.version)}</p>
              <button type="button" onClick={() => router.refresh()} className="bg-primary text-primary-foreground mt-2 h-11 w-full rounded-md text-base font-medium">Show the day as saved</button>
            </div>
          )}
          {refusal && refusal.reason === "nothing-changed" && <p role="status" className="text-muted-foreground text-sm">{NOTHING_CHANGED}</p>}
          {refusal && refusal.reason !== "nothing-changed" && !(refusal.reason === "conflict" && refusal.current) && <p role="alert" className="text-destructive text-sm">{refusal.message}</p>}
        </section>
      )}

      {saved.version >= 2 && (
        <section className="rounded-xl border px-4">
          <Expander label="Change log" sub={`${log.length} entr${log.length === 1 ? "y" : "ies"}, newest first`}>
            <ul className="space-y-3 pt-1">
              {log.map((r, i) => (
                <li key={i} className="text-sm">
                  <span className="block break-words font-medium">Version {r.version} · {r.by}</span>
                  <span className="text-muted-foreground block text-xs">{r.when}</span>
                  <span className="block break-words">{r.what}</span>
                </li>
              ))}
            </ul>
          </Expander>
        </section>
      )}

      <ReconcileNotice text={unreconciled} />
      <DetailSections report={report} staff={saved.snapshot.staff} breakdown={breakdown} />

      <div className="bg-background fixed inset-x-0 bottom-0 z-30 border-t px-3 py-2.5 backdrop-blur lg:left-64">
        <div className="mx-auto max-w-[720px] space-y-2">
          {settled ? (
            <p role="status" className="text-muted-foreground text-center text-xs">
              {UPDATING_SCREEN}{" "}
              <button type="button" onClick={() => window.location.reload()} className="text-primary min-h-11 px-2 font-medium underline underline-offset-4">{RELOAD_BUTTON}</button>
            </p>
          ) : (
            editing && editBlock && <p role="alert" className="text-muted-foreground text-center text-xs">{editBlock}</p>
          )}
          {!editing && !saved.check && (
            <button
              type="button" onClick={() => setSheet("check")} disabled={saved.check !== null || settled}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#F2C27E] bg-[#FFE4C2] text-base font-bold text-[#7A3B00] disabled:opacity-50"
            >
              <ShieldCheck className="size-5" aria-hidden /> Admin check
            </button>
          )}
          {/* checked: one version is checked once, so the button is kept (off) for the record but not shown */}
          {!editing && saved.check && <button type="button" disabled className="hidden">Checked</button>}
          {/* the same four places on every day screen; one that cannot be used now is grey */}
          {editing ? (
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button" onClick={send} disabled={pending || settled || editBlock !== null}
                className={`${BAR_BUTTON} bg-primary text-primary-foreground border-primary disabled:opacity-50`}
              >
                <Save className="size-5" aria-hidden /> {pending ? "Saving…" : "Save changes"}
              </button>
              <button type="button" onClick={cancelEdit} disabled={settled || pending} className={`${BAR_BUTTON} bg-background disabled:opacity-50`}>
                <X className="size-5" aria-hidden /> Cancel
              </button>
              <Action compact href={null} icon={<Printer className="size-5" aria-hidden />} label="Print" variant="outline" />
              <Action compact href={null} icon={<Download className="size-5" aria-hidden />} label="Download PDF" variant="outline" />
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              <button type="button" disabled className={`${BAR_BUTTON} bg-background opacity-50`}>
                <Save className="size-5" aria-hidden /> Save day
              </button>
              <button type="button" onClick={() => sessionDispatch({ type: "start" })} disabled={settled} className={`${BAR_BUTTON} bg-background disabled:opacity-50`}>
                <Pencil className="size-5" aria-hidden /> Edit
              </button>
              <Action compact href={settled ? null : docHref("print")} icon={<Printer className="size-5" aria-hidden />} label="Print" variant="outline" />
              <Action compact href={settled ? null : docHref("pdf")} icon={<Download className="size-5" aria-hidden />} label="Download PDF" variant="outline" />
            </div>
          )}
        </div>
      </div>

      {sheet === "bank" && (
        <BankSheet
          inDrawerCents={editFlow.shouldBe - editFlow.bankTotal}
          onClose={() => setSheet(null)}
          onAdd={(line: BankLine) => {
            dispatch({ type: "bankAdd", line });
            setSheet(null);
          }}
        />
      )}
      {sheet === "check" && (
        <CheckSheet date={date} version={saved.version} shouldBe={cash.shouldBeInDrawer} bankTotal={cash.bankTotal} left={cash.leftInDrawer} admins={admins} onClose={() => setSheet(null)} onSaved={() => { setSettled(true); router.refresh(); }} />
      )}
      {sheet === "diff" && <LiveDiffSheet diffs={liveDiffs} savedLeft={cash.leftInDrawer} liveLeft={liveLeft} onClose={() => setSheet(null)} />}
      {sheet === "resave" && (
        <SaveSheet
          mode="resave" date={date} dateText={dateText} baseVersion={saved.version}
          numbers={{ collected: live.collected, deductions: live.deductions, shouldBe: cash.bringForward + live.collected + liveOtherCash - live.deductions, bankTotal: cash.bankTotal, left: liveLeft, ...(live.otherCash || live.otherBank ? { otherCash: liveOtherCash, otherBank: live.otherBank ?? 0 } : {}) }}
          bankCount={saved.bank.length} doners={doners}
          bringForward={cash.bringForward > 0 ? (cash.bringForward / 100).toFixed(2) : ""}
          bank={saved.bank.map((b) => ({ cents: b.cents, time: b.time, slip: b.slip, note: b.note }))}
          onClose={() => setSheet(null)}
          onSaved={() => { setSettled(true); router.refresh(); }}
        />
      )}
    </div>
  );
}
