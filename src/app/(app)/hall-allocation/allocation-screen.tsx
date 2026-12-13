"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertTriangle, ChevronRight, DoorOpen, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HallIcon } from "@/lib/hall-icons";
import type { AllocatedClass } from "@/lib/halls";

import { reassignHall } from "./actions";

export type HallOption = { id: number; name: string; icon: string };

/**
 * Today's rooms, and the one control that changes them.
 *
 * Phone layout: one card per class (full name, teacher and time), the hall as a big chip with its picture, and ONE sheet of hall tiles to
 * change it. A move is for THIS DATE only (the class's usual hall is never written), shown as "Moved for this day · usually X" with a
 * button back. A clash is a WARNING in the sheet before you choose and again after saving (rule 25), never a refusal.
 */
export function AllocationScreen({
  date,
  today,
  classes,
  halls,
  clashes,
  dateFilter,
}: {
  date: string;
  today: string;
  /**
   * Straight from the server render. Deliberately NOT copied into state: the action revalidates this route, so the refreshed props ARE the
   * new grid — a state copy would go stale the moment someone else moved a class.
   */
  classes: AllocatedClass[];
  halls: HallOption[];
  /** class key -> hall id -> who is already there at that time (warning text), from the server. */
  clashes: Record<string, Record<number, string>>;
  dateFilter: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "warn" | "error"; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pickingKey, setPickingKey] = useState<string | null>(null);
  const [onlyNone, setOnlyNone] = useState(false);

  function move(klass: AllocatedClass, hallId: string) {
    setBusyKey(klass.key);
    setMessage(null);
    const form = new FormData();
    form.set("date", date);
    form.set("kind", klass.kind);
    form.set("classId", String(klass.id));
    form.set("hallId", hallId);

    startTransition(async () => {
      const res = await reassignHall(form);
      setBusyKey(null);
      if (!res.ok) {
        setMessage({ kind: "error", text: res.error });
        return;
      }
      if (res.warning) setMessage({ kind: "warn", text: res.warning });
      // The action revalidates the route; this pulls the re-resolved grid so the open page shows it without a reload.
      router.refresh();
    });
  }

  const unassigned = classes.filter((c) => !c.hall).length;
  const shown = onlyNone ? classes.filter((c) => !c.hall) : classes;
  const picking = classes.find((c) => c.key === pickingKey) ?? null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hall Allocation</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Which room each class is in {date === today ? "today" : "on this day"}. A move here is for that one day only; the usual hall stays as it is.
        </p>
      </div>

      {dateFilter}

      {message && (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${
            message.kind === "warn" ? "border-[#E8851C] bg-[#FFE9CF] text-[#6B3200]" : "border-destructive text-destructive"
          }`}
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {message.text}
        </p>
      )}

      {classes.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <DoorOpen className="text-muted-foreground mx-auto size-8" aria-hidden />
          <p className="mt-3 font-medium">No classes on this day</p>
          <p className="text-muted-foreground mt-1 text-sm">Nothing recurring is scheduled and no additional class is set.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-muted-foreground mr-auto text-sm">
              {classes.length} {classes.length === 1 ? "class" : "classes"}
              {unassigned > 0 && ` · ${unassigned} with no hall`}
            </p>
            {unassigned > 0 && (
              <button
                type="button"
                aria-pressed={onlyNone}
                onClick={() => setOnlyNone((v) => !v)}
                className={`min-h-11 rounded-full border px-4 text-sm font-medium ${onlyNone ? "border-[#E8851C] bg-[#FFE9CF] text-[#6B3200]" : "bg-white"}`}
              >
                {onlyNone ? "Show all" : "Only no hall"}
              </button>
            )}
          </div>

          <ul className="space-y-2">
            {shown.map((c) => (
              <li key={c.key} className="rounded-2xl border bg-white p-3">
                <p className="text-base font-semibold break-words">{c.course}</p>
                <p className="text-muted-foreground text-sm">
                  {c.teacher} · {c.startTime}–{c.endTime}
                  {c.kind === "ADDITIONAL" && " · additional class"}
                </p>

                <button
                  type="button"
                  disabled={pending && busyKey === c.key}
                  onClick={() => setPickingKey(c.key)}
                  className={`focus-visible:ring-ring mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 text-left focus-visible:ring-2 focus-visible:outline-none ${
                    c.hall ? "bg-[#f8f4fd]" : "border-[#E8851C] bg-[#FFF3E3]"
                  }`}
                  aria-label={`Hall for ${c.course}: ${c.hall?.name ?? "none yet"}. Tap to change.`}
                >
                  <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${c.hall ? "bg-[#f1e8fb] text-[#6b2fb3]" : "bg-[#FFE9CF] text-[#6B3200]"}`}>
                    {c.hall ? <HallIcon icon={c.hall.icon} className="size-5" /> : <DoorOpen className="size-5" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1 text-base font-medium">{c.hall ? c.hall.name : "No hall yet"}</span>
                  <span className="text-muted-foreground text-sm">{pending && busyKey === c.key ? "Saving…" : "Change"}</span>
                  <ChevronRight className="text-muted-foreground size-5 shrink-0" aria-hidden />
                </button>

                {c.overridden && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-sm text-[#6b2fb3]">Moved for this day · usually {c.defaultHall?.name ?? "no hall"}</span>
                    <Button
                      variant="outline"
                      className="h-11 gap-1.5"
                      disabled={pending && busyKey === c.key}
                      onClick={() => move(c, "")}
                    >
                      <RotateCcw className="size-4" aria-hidden />
                      Back to usual
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {picking && (
        <HallSheet
          key={picking.key}
          klass={picking}
          halls={halls}
          clash={clashes[picking.key] ?? {}}
          onClose={() => setPickingKey(null)}
          onChoose={(hallId) => {
            setPickingKey(null);
            // Choosing the hall it is already in changes nothing: no write, no new override.
            if (picking.hall?.id !== hallId) move(picking, String(hallId));
          }}
          onReset={() => {
            setPickingKey(null);
            move(picking, "");
          }}
        />
      )}
    </div>
  );
}

function HallSheet({
  klass,
  halls,
  clash,
  onClose,
  onChoose,
  onReset,
}: {
  klass: AllocatedClass;
  halls: HallOption[];
  clash: Record<number, string>;
  onClose: () => void;
  onChoose: (hallId: number) => void;
  onReset: () => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="break-words">Hall for {klass.course}</DialogTitle>
          <DialogDescription>
            {klass.teacher} · {klass.startTime}–{klass.endTime}. One day only.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          {halls.map((h) => {
            const current = klass.hall?.id === h.id;
            const note = clash[h.id];
            return (
              <button
                key={h.id}
                type="button"
                aria-pressed={current}
                onClick={() => onChoose(h.id)}
                className={`focus-visible:ring-ring flex min-h-16 flex-col items-start gap-1 rounded-xl border p-2.5 text-left focus-visible:ring-2 focus-visible:outline-none ${
                  current ? "border-primary bg-[#f1e8fb] ring-primary ring-2" : "bg-white"
                }`}
              >
                <span className="flex w-full items-center gap-2">
                  <HallIcon icon={h.icon} className="size-5 shrink-0 text-[#6b2fb3]" />
                  <span className="min-w-0 flex-1 text-sm font-semibold break-words">{h.name}</span>
                </span>
                {note && <span className="text-xs font-medium text-[#92400e]">In use: {note}</span>}
              </button>
            );
          })}
          {/* A room that has since been turned off still names itself on the class that is in it. */}
          {klass.hall && !halls.some((h) => h.id === klass.hall!.id) && (
            <div className="col-span-2 rounded-xl border bg-[#f4f4f6] p-2.5 text-sm">{klass.hall.name} (turned off) is the current hall.</div>
          )}
        </div>

        {halls.length === 0 && <p className="text-muted-foreground text-sm">There are no halls yet. Add one under Setup → Halls.</p>}

        <div className="flex flex-col gap-2">
          {klass.overridden && (
            <Button variant="outline" className="h-11 gap-1.5" onClick={onReset}>
              <RotateCcw className="size-4" aria-hidden />
              Back to usual hall ({klass.defaultHall?.name ?? "no hall"})
            </Button>
          )}
          <Button variant="outline" className="h-11" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
