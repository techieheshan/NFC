"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertTriangle, Check, DoorOpen, Pencil, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { hallColor } from "@/lib/hall-colors";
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
  // Which classes are listed: all, only those with no hall, or only one hall. A filter, never a copy of the rows (rule 17).
  const [filter, setFilter] = useState<"all" | "none" | number>("all");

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
  const shown = classes.filter((c) => (filter === "all" ? true : filter === "none" ? !c.hall : c.hall?.id === filter));
  // Halls that have a class today, with how many (the chips under the day bar). Counted from the same rows the cards show.
  const used = new Map<number, { hall: NonNullable<AllocatedClass["hall"]>; count: number }>();
  for (const c of classes) if (c.hall) used.set(c.hall.id, { hall: c.hall, count: (used.get(c.hall.id)?.count ?? 0) + 1 });
  const usedList = [...used.values()].sort((a, b) => a.hall.name.localeCompare(b.hall.name));
  const picking = classes.find((c) => c.key === pickingKey) ?? null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hall Allocation</h1>
        <p className="hidden sm:block text-muted-foreground mt-1 text-sm">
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
          <div className="flex flex-wrap gap-2" role="group" aria-label="Show classes in">
            <FilterChip active={filter === "all"} onClick={() => setFilter("all")} color="#6b2fb3" tint="#f1e8fb" ink="#4a1f7d">
              All · {classes.length}
            </FilterChip>
            {unassigned > 0 && (
              <FilterChip active={filter === "none"} onClick={() => setFilter("none")} color="#E8851C" tint="#FFE9CF" ink="#6B3200">
                No hall · {unassigned}
              </FilterChip>
            )}
            {usedList.map(({ hall, count }) => {
              const col = hallColor(hall.id);
              return (
                <FilterChip key={hall.id} active={filter === hall.id} onClick={() => setFilter(hall.id)} color={col.solid} tint={col.tint} ink={col.ink}>
                  <HallIcon icon={hall.icon} className="size-4" />
                  {hall.name} · {count}
                </FilterChip>
              );
            })}
          </div>

          <ul className="space-y-3">
            {shown.length === 0 && <li className="text-muted-foreground rounded-2xl border border-dashed p-6 text-center text-sm">No classes match.</li>}
            {shown.map((c) => {
              const col = c.hall ? hallColor(c.hall.id) : null;
              const saving = pending && busyKey === c.key;
              return (
                <li
                  key={c.key}
                  className="overflow-hidden rounded-2xl border bg-white"
                  style={{ borderLeft: `8px solid ${col ? col.solid : "#E8851C"}` }}
                >
                  <div className="p-3">
                    <p className="text-base leading-snug font-semibold break-words">{c.course}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="rounded-full bg-[#f1e8fb] px-2.5 py-0.5 text-sm font-semibold text-[#4a1f7d]">
                        {c.startTime}–{c.endTime}
                      </span>
                      <span className="text-muted-foreground text-sm">
                        {c.teacher}
                        {c.kind === "ADDITIONAL" && " · additional class"}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setPickingKey(c.key)}
                      className="focus-visible:ring-ring mt-3 flex min-h-16 w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none"
                      style={{ backgroundColor: col ? col.tint : "#FFF3E3", borderColor: col ? col.edge : "#E8851C", color: col ? col.ink : "#6B3200" }}
                      aria-label={`Hall for ${c.course}: ${c.hall?.name ?? "none yet"}. Tap to change.`}
                    >
                      <span className="grid size-11 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: col ? col.solid : "#E8851C" }}>
                        {c.hall ? <HallIcon icon={c.hall.icon} className="size-6" /> : <DoorOpen className="size-6" aria-hidden />}
                      </span>
                      <span className="min-w-0 flex-1 text-lg leading-tight font-bold break-words">{c.hall ? c.hall.name : "No hall yet"}</span>
                      <span
                        className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-white"
                        style={{ backgroundColor: col ? col.solid : "#E8851C" }}
                      >
                        <Pencil className="size-4" aria-hidden />
                        {saving ? "Saving…" : c.hall ? "Change" : "Choose"}
                      </span>
                    </button>

                    {c.overridden && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-[#f1e8fb] p-2">
                        <span className="min-w-0 flex-1 px-1 text-sm font-medium text-[#4a1f7d]">
                          Moved for this day · usually {c.defaultHall?.name ?? "no hall"}
                        </span>
                        <Button variant="outline" className="h-11 gap-1.5 bg-white" disabled={saving} onClick={() => move(c, "")}>
                          <RotateCcw className="size-4" aria-hidden />
                          Back to usual
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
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
            const usual = klass.defaultHall?.id === h.id;
            const note = clash[h.id];
            const col = hallColor(h.id);
            return (
              <button
                key={h.id}
                type="button"
                aria-pressed={current}
                onClick={() => onChoose(h.id)}
                className="focus-visible:ring-ring flex min-h-24 flex-col items-start gap-1.5 rounded-xl border-2 p-2.5 text-left focus-visible:ring-2 focus-visible:outline-none"
                style={
                  current
                    ? { backgroundColor: col.solid, borderColor: col.solid, color: "#ffffff" }
                    : { backgroundColor: col.tint, borderColor: col.edge, color: col.ink }
                }
              >
                <span className="flex w-full items-center gap-2">
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-full"
                    style={current ? { backgroundColor: "#ffffff", color: col.solid } : { backgroundColor: col.solid, color: "#ffffff" }}
                  >
                    <HallIcon icon={h.icon} className="size-5" />
                  </span>
                  {current && <Check className="ml-auto size-5 shrink-0" aria-label="Current hall" />}
                </span>
                <span className="text-sm leading-tight font-bold break-words">{h.name}</span>
                {usual && !current && <span className="text-xs font-semibold opacity-80">Usual hall</span>}
                {note && (
                  <span className="rounded-md bg-[#FFE9CF] px-1.5 py-0.5 text-xs font-semibold text-[#6B3200]">In use: {note}</span>
                )}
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

function FilterChip({
  active,
  onClick,
  color,
  tint,
  ink,
  children,
}: {
  active: boolean;
  onClick: () => void;
  color: string;
  tint: string;
  ink: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-semibold"
      style={active ? { backgroundColor: color, borderColor: color, color: "#ffffff" } : { backgroundColor: tint, borderColor: tint, color: ink }}
    >
      {children}
    </button>
  );
}
