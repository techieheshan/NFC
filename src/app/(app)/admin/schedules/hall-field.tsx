"use client";

import { DoorOpen } from "lucide-react";

import { hallColor } from "@/lib/hall-colors";
import { HallIcon } from "@/lib/hall-icons";

import type { HallOption } from "./actions";

/**
 * The room a class meets in, as coloured tiles (radios).
 *
 * Optional on purpose — a class with no hall resolves to "unassigned" rather than blocking the form — and keyed on the echoed value
 * for the same reason every other choice here is: React resets the form after the action resolves, and `defaultChecked` alone would
 * drop the choice on a validation error.
 */
export function HallField({
  name,
  label,
  value,
  halls,
  current,
}: {
  name: string;
  label: string;
  /** The echoed/stored id as a string, "" for unassigned. */
  value: string;
  halls: HallOption[];
  /** A hall already set on the row but now deactivated — still shown. */
  current?: HallOption | null;
}) {
  // A deactivated hall stays selectable on the row that already uses it, so editing the time cannot silently move the class.
  const missing = current && !halls.some((h) => h.id === current.id) ? current : null;
  const options = [
    ...halls.map((h) => ({ ...h, off: false })),
    ...(missing ? [{ ...missing, off: true }] : []),
  ];

  return (
    <fieldset key={`${name}-${value}`}>
      <legend className="sr-only">{label}</legend>
      <div className="grid grid-cols-3 gap-2">
        <HallTile name={name} value="" checked={value === ""} solid="#B45309" tint="#FFF3E3" edge="#F2C078" ink="#6B3200">
          <DoorOpen className="size-5" aria-hidden />
          No hall yet
        </HallTile>
        {options.map((h) => {
          const col = hallColor(h.id);
          return (
            <HallTile key={h.id} name={name} value={String(h.id)} checked={value === String(h.id)} solid={col.solid} tint={col.tint} edge={col.edge} ink={col.ink}>
              <HallIcon icon={h.icon} className="size-5" />
              {h.name}
              {h.off && <span className="text-[11px] font-medium">(turned off)</span>}
            </HallTile>
          );
        })}
      </div>
    </fieldset>
  );
}

function HallTile({
  name,
  value,
  checked,
  solid,
  tint,
  edge,
  ink,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  solid: string;
  tint: string;
  edge: string;
  ink: string;
  children: React.ReactNode;
}) {
  return (
    <label className="relative cursor-pointer">
      <input type="radio" name={name} value={value} defaultChecked={checked} className="peer sr-only" />
      <span
        className="flex h-full min-h-16 flex-col items-center justify-center gap-1 rounded-xl border-2 border-[var(--edge)] bg-[var(--tint)] p-1.5 text-center text-xs leading-tight font-semibold break-words text-[var(--ink)] peer-checked:border-[var(--solid)] peer-checked:bg-[var(--solid)] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2"
        style={{ "--solid": solid, "--tint": tint, "--edge": edge, "--ink": ink } as React.CSSProperties}
      >
        {children}
      </span>
    </label>
  );
}
