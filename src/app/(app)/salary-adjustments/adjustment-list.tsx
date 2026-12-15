"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Ban, ChevronDown, ChevronUp, Gift, Lock, Printer, ReceiptText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents, formatMoney } from "@/lib/cents";
import { friendlyDate } from "@/lib/friendly-date";
import { adjustmentStory } from "@/lib/salary-adjustment-report";

import { cancelSalaryAdjustment, type ActionState, type AdjustmentRow } from "./actions";

const EMPTY: ActionState = { ok: false };

const TONES = {
  Cost: { Icon: ReceiptText, edge: "border-[#f3c77a]", head: "bg-[#fdf0d5] text-[#854d0e]" },
  Bonus: { Icon: Gift, edge: "border-[#8fd3a8]", head: "bg-[#def7e6] text-[#166534]" },
};
const OFF = { edge: "border-border", head: "bg-muted text-muted-foreground" };

/**
 * One closed line per adjustment; tap it to see who paid or got what (the same words as the report), who agreed, and the buttons.
 */
export function AdjustmentList({ rows, label }: { rows: AdjustmentRow[]; label: string }) {
  const [cancelling, setCancelling] = useState<AdjustmentRow | null>(null);
  if (rows.length === 0) return <p className="rounded-xl border border-dashed p-6 text-center text-sm">No salary adjustments in {label}.</p>;
  return (
    <>
      <ul className="space-y-2">
        {rows.map((r) => {
          const s = adjustmentStory(r);
          const tone = TONES[s.kind];
          const colours = r.cancelled ? OFF : tone;
          return (
            <li key={r.id}>
              <details className={`group overflow-hidden rounded-xl border-2 ${colours.edge}`}>
                <summary className={`focus-visible:ring-ring flex min-h-14 cursor-pointer list-none items-center gap-2.5 px-3 py-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:outline-none [&::-webkit-details-marker]:hidden ${colours.head}`}>
                  <tone.Icon className="size-5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-semibold break-words ${r.cancelled ? "line-through" : ""}`}>{r.title}</span>
                    <span className="block text-xs tabular-nums">{s.kind} {formatMoney(r.total)}{r.cancelled ? " · Cancelled" : ""}</span>
                  </span>
                  <ChevronDown className="size-4 shrink-0 group-open:hidden" aria-hidden />
                  <ChevronUp className="hidden size-4 shrink-0 group-open:block" aria-hidden />
                </summary>
                <dl className="text-sm">
                  {s.lines.map((l, i) => (
                    <div key={i} className="flex justify-between gap-3 border-b px-3 py-2">
                      <dt className="min-w-0 break-words">{l.label}</dt>
                      <dd className="shrink-0 tabular-nums">{formatCents(l.cents)}</dd>
                    </div>
                  ))}
                  {s.people !== s.total && (
                    <div className="flex justify-between gap-3 border-b px-3 py-2 font-semibold">
                      <dt>{s.peopleLabel}</dt>
                      <dd className="tabular-nums">{formatCents(s.people)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 border-b px-3 py-2 font-bold">
                    <dt>{s.totalLabel}</dt>
                    <dd className="tabular-nums">{formatCents(s.total)}</dd>
                  </div>
                </dl>
                <div className="space-y-2 p-3">
                  <p className="text-muted-foreground text-xs break-words">{r.source}</p>
                  <p className="text-muted-foreground text-xs break-words">Agreed {friendlyDate(r.consentOn)}: {r.consentNote} · entered by {r.createdBy}</p>
                  {r.cancelled && <p className="text-muted-foreground text-xs break-words">Cancelled by {r.cancelledBy ?? "an admin"}: {r.cancelReason}</p>}
                  {!r.cancelled && r.locked && <p className="text-muted-foreground flex items-center gap-1 text-xs"><Lock className="size-3.5" aria-hidden />Month closed</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" className="min-h-11 gap-1.5"><Link href={`/salary-adjustments/${r.id}/notice`}><Printer className="size-4" aria-hidden />Notice to sign</Link></Button>
                    {!r.cancelled && !r.locked && <Button variant="outline" className="min-h-11 gap-1.5" onClick={() => setCancelling(r)}><Ban className="size-4" aria-hidden />Cancel</Button>}
                  </div>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      {cancelling && <CancelDialog row={cancelling} onClose={() => setCancelling(null)} />}
    </>
  );
}

function CancelDialog({ row, onClose }: { row: AdjustmentRow; onClose: () => void }) {
  const [state, action, pending] = useActionState(cancelSalaryAdjustment, EMPTY);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state.ok, onClose]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={row.id} />
          <DialogHeader>
            <DialogTitle>Cancel “{row.title}”?</DialogTitle>
            <DialogDescription>The pay lines are removed from the payslips and the staff list. The record stays here as cancelled. To change an amount, cancel it and make a new one.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reason">Reason</Label>
            <Input id="reason" name="reason" autoComplete="off" defaultValue={state.values?.reason ?? ""} required className="h-11" />
          </div>
          {state.error && <p role="alert" className="text-destructive text-sm">{state.error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>Keep it</Button>
            <Button type="submit" variant="destructive" className="min-h-11" disabled={pending}>{pending ? "Cancelling…" : "Cancel adjustment"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
