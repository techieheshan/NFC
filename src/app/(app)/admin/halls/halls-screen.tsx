"use client";

import { useActionState, useEffect, useState } from "react";
import { Pencil, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HALL_ICON_KEYS, HallIcon } from "@/lib/hall-icons";

import { createHall, setHallActive, updateHall, type ActionState } from "./actions";

const EMPTY: ActionState = { ok: false };

export type HallRow = { id: number; name: string; icon: string; active: boolean };

/**
 * Halls are reference data with a picture. The icon is what staff actually navigate by on the allocation grid, so choosing one is part of
 * creating the room. Phone layout: one card per hall (icon, name, status, two 44 px buttons) and ONE sheet for Add / Edit with the icon picker
 * inside it — not a row of tiny pictures under every hall. Same actions and rules as before: renaming renames everywhere, a hall is turned off
 * rather than deleted, because schedules and past allocations point at it.
 */
export function HallsScreen({ rows }: { rows: HallRow[] }) {
  const [editing, setEditing] = useState<HallRow | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Halls</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {rows.filter((r) => r.active).length} on of {rows.length}. A hall is turned off, never deleted: schedules and past days point at it.
          </p>
        </div>
        <Button className="h-11 shrink-0 gap-1.5" onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden />
          Add hall
        </Button>
      </div>

      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className={`flex flex-col gap-3 rounded-2xl border bg-white p-3 sm:flex-row sm:items-center ${row.active ? "" : "opacity-60"}`}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f1e8fb] text-[#6b2fb3]">
                <HallIcon icon={row.icon} className="size-5" />
              </span>
              <span className="min-w-0 flex-1 text-base font-medium break-words">{row.name}</span>
              <Badge variant={row.active ? "default" : "secondary"}>{row.active ? "Active" : "Off"}</Badge>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="h-11 flex-1 gap-1.5 sm:flex-none" onClick={() => setEditing(row)}>
                <Pencil className="size-4" aria-hidden />
                Edit
              </Button>
              <form action={setHallActive} className="flex flex-1 sm:flex-none">
                <input type="hidden" name="id" value={row.id} />
                <input type="hidden" name="active" value={row.active ? "false" : "true"} />
                <Button type="submit" variant="outline" className="h-11 flex-1">
                  {row.active ? "Deactivate" : "Reactivate"}
                </Button>
              </form>
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="text-muted-foreground rounded-2xl border p-4 text-sm">No halls yet.</li>}
      </ul>

      <HallSheet key={creating ? "create" : "create-closed"} open={creating} onOpenChange={setCreating} title="Add hall" action={createHall} submitLabel="Add" />
      <HallSheet
        key={editing ? `edit-${editing.id}` : "edit-closed"}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Edit hall"
        action={updateHall}
        submitLabel="Save"
        row={editing}
      />
    </div>
  );
}

function HallSheet({
  open,
  onOpenChange,
  title,
  action,
  submitLabel,
  row,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  row?: HallRow | null;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);

  // Close only once the server confirms the write, so a duplicate-name error stays visible in the sheet that caused it.
  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const current = row?.icon ?? HALL_ICON_KEYS[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Do not grab focus on open: on a phone that raises the keyboard over the icons. */}
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>Name the room and pick its picture.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-4">
            {row && <input type="hidden" name="id" value={row.id} />}
            <div className="space-y-2">
              <Label htmlFor="hall-name">Name</Label>
              <Input id="hall-name" name="name" defaultValue={row?.name ?? ""} placeholder="e.g. Blue Sky" autoComplete="off" required />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Icon</legend>
              <div className="grid grid-cols-6 gap-2">
                {HALL_ICON_KEYS.map((key) => (
                  <label key={key} className="relative block" title={key}>
                    <input type="radio" name="icon" value={key} defaultChecked={key === current} className="peer sr-only" aria-label={key} />
                    <span className="peer-checked:ring-primary peer-focus-visible:ring-ring grid size-11 place-items-center rounded-xl border peer-checked:bg-[#f1e8fb] peer-checked:ring-2 peer-focus-visible:ring-2">
                      <HallIcon icon={key} className="size-5" />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {state.error && (
              <p role="alert" className="text-destructive text-sm">
                {state.error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="h-11" disabled={pending}>
              {pending ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
