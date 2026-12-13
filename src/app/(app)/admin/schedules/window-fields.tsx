"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * The two attendance-window offsets, shared by both forms. Folded away because the usual value is rarely changed; the closed row says
 * what is set. The inputs stay in the form while folded, so they are always submitted.
 *
 * They are relative to different ends of the class, which is the part people get wrong — so the hint spells out the resulting times.
 */
export function WindowFields({
  opensBefore = 30,
  closesBefore = 30,
}: {
  opensBefore?: number;
  closesBefore?: number;
}) {
  const [opens, setOpens] = useState(String(opensBefore));
  const [closes, setCloses] = useState(String(closesBefore));
  return (
    <details className="rounded-2xl border">
      <summary className="flex min-h-14 cursor-pointer flex-col justify-center px-3 py-2">
        <span className="text-base font-semibold">Attendance window</span>
        <span className="text-muted-foreground text-xs">
          Opens {opens || 0} min before start, closes {closes || 0} min before end. Tap to change.
        </span>
      </summary>
      <div className="space-y-2 p-3 pt-0">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="attendanceOpensBeforeMin">Opens (min before start)</Label>
            <Input
              id="attendanceOpensBeforeMin"
              name="attendanceOpensBeforeMin"
              type="number"
              inputMode="numeric"
              className="h-11"
              min="0"
              step="1"
              defaultValue={opensBefore}
              onChange={(e) => setOpens(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="attendanceClosesBeforeMin">Closes (min before end)</Label>
            <Input
              id="attendanceClosesBeforeMin"
              name="attendanceClosesBeforeMin"
              type="number"
              inputMode="numeric"
              className="h-11"
              min="0"
              step="1"
              defaultValue={closesBefore}
              onChange={(e) => setCloses(e.target.value)}
            />
          </div>
        </div>
        <p className="text-muted-foreground text-xs">
          Opens counts back from the <strong>start</strong>, closes counts back from the <strong>end</strong>. A 3:00–5:00 class with
          30 / 30 accepts marks between 2:30 and 4:30.
        </p>
      </div>
    </details>
  );
}
