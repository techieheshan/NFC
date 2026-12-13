"use client";

import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DAY_COLORS } from "@/lib/day-colors";
import { DAYS, DAY_LABEL, DAY_SHORT } from "@/lib/schedule-time";

/** The pieces the two class forms (weekly and additional) are built from. The field NAMES are what the server actions read. */

export function FormSection({ step, title, children }: { step: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border p-3">
      <h3 className="flex items-center gap-2 text-base font-semibold">
        <span className="bg-primary text-primary-foreground grid size-7 shrink-0 place-items-center rounded-full text-sm">{step}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

/**
 * The weekday as seven coloured buttons (radios named `dayOfWeek`). Uncontrolled on purpose: React resets a form once its action
 * resolves, so the group is keyed on the echoed value to come back with what was submitted (same reason as every select here).
 */
export function DayChips({ value }: { value: string }) {
  return (
    <fieldset key={`day-${value}`}>
      <legend className="sr-only">Day of week</legend>
      <div className="grid grid-cols-4 gap-2">
        {DAYS.map((d) => {
          const col = DAY_COLORS[d];
          return (
            <label key={d} className="relative cursor-pointer">
              <input type="radio" name="dayOfWeek" value={d} defaultChecked={value === d} required className="peer sr-only" />
              <span
                className="flex min-h-12 items-center justify-center rounded-xl border-2 border-[var(--edge)] bg-[var(--tint)] text-sm font-bold text-[var(--ink)] peer-checked:border-[var(--solid)] peer-checked:bg-[var(--solid)] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2"
                style={{ "--solid": col.solid, "--tint": col.tint, "--edge": col.edge, "--ink": col.ink } as React.CSSProperties}
              >
                <span aria-hidden>{DAY_SHORT[d]}</span>
                <span className="sr-only">{DAY_LABEL[d]}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const LENGTHS = [
  { minutes: 60, label: "1 h" },
  { minutes: 90, label: "1½ h" },
  { minutes: 120, label: "2 h" },
  { minutes: 180, label: "3 h" },
];

/** Start and end side by side, with "how long" buttons that fill in the end time from the start. */
export function TimeFields({ start, end }: { start: string; end: string }) {
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);

  function setLength(minutes: number) {
    const from = startRef.current;
    const to = endRef.current;
    if (!from || !to) return;
    const m = /^(\d{2}):(\d{2})/.exec(from.value);
    if (!m) {
      from.focus();
      return;
    }
    // A class cannot run past midnight here: stop at 23:59.
    const total = Math.min(Number(m[1]) * 60 + Number(m[2]) + minutes, 23 * 60 + 59);
    to.value = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="startTime">Starts</Label>
          <Input ref={startRef} id="startTime" name="startTime" type="time" className="h-12 text-base" defaultValue={start} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="endTime">Ends</Label>
          <Input ref={endRef} id="endTime" name="endTime" type="time" className="h-12 text-base" defaultValue={end} required />
        </div>
      </div>
      <div className="flex gap-2" role="group" aria-label="Set the end time from the length">
        {LENGTHS.map((l) => (
          <Button key={l.minutes} type="button" variant="outline" className="h-11 flex-1 px-1" onClick={() => setLength(l.minutes)}>
            {l.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Cancel and the save button, always in reach at the bottom of a long form; the server's refusal sits right above them. */
export function FormFooter({
  error,
  pending,
  submitLabel,
  onCancel,
}: {
  error?: string;
  pending: boolean;
  submitLabel: string;
  onCancel: () => void;
}) {
  return (
    <div className="bg-popover sticky -bottom-4 -mx-4 -mb-4 space-y-2 border-t p-3">
      {error && (
        <p role="alert" className="text-destructive text-sm font-medium">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="h-12 flex-1" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="h-12 flex-[2] text-base" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </div>
  );
}
