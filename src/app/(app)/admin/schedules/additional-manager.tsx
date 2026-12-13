"use client";

import { useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { DoorOpen, Lock, Pencil, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { friendlyDate } from "@/lib/friendly-date";
import { hallColor } from "@/lib/hall-colors";
import { HallIcon } from "@/lib/hall-icons";
import { attendanceWindow, formatTime } from "@/lib/schedule-time";

import type { ActionState, AdditionalRow, DateRange, HallOption } from "./actions";
import { CoursePicker, type CourseOption } from "./course-picker";
import { HallField } from "./hall-field";
import { WindowFields } from "./window-fields";

const EMPTY: ActionState = { ok: false };

type Props = {
  initialRows: AdditionalRow[];
  filterArgs: DateRange;
  courses: CourseOption[];
  halls: HallOption[];
  filters: React.ReactNode;
  today: string;
  listAction: (range: DateRange) => Promise<AdditionalRow[]>;
  createAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  updateAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  deleteAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

export function AdditionalManager({
  initialRows,
  filterArgs,
  courses,
  halls,
  filters,
  today,
  listAction,
  createAction,
  updateAction,
  deleteAction,
}: Props) {
  // Seeded from the server render; the parent remounts this on filter change.
  const [rows, setRows] = useState(initialRows);
  const [, startTransition] = useTransition();

  // Re-read through the guarded list action after a write. This also refreshes
  // attendanceCount, which is what gates the delete button.
  const onChanged = useCallback(() => {
    startTransition(async () => setRows(await listAction(filterArgs)));
  }, [listAction, filterArgs]);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdditionalRow | null>(null);
  const [deleting, setDeleting] = useState<AdditionalRow | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          {rows.length} one-off {rows.length === 1 ? "class" : "classes"}
        </p>
        <Button
          onClick={() => setCreating(true)}
          className="h-11 gap-2"
          disabled={courses.length === 0}
        >
          <Plus className="size-4" aria-hidden />
          Add class
        </Button>
      </div>

      {filters}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">No additional classes</p>
          <p className="text-muted-foreground mt-1 text-sm">
            One-off dated sessions (a Poya-day class, say) appear here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const w = attendanceWindow(row);
            const used = row.attendanceCount > 0;
            const past = row.date < today;
            const col = row.hall ? hallColor(row.hall.id) : null;
            return (
              <li
                key={row.id}
                className={`overflow-hidden rounded-2xl border bg-white ${past ? "opacity-80" : ""}`}
                style={{ borderLeft: `8px solid ${past ? "#c9c6d1" : col ? col.solid : "#E8851C"}` }}
              >
                <div className="p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#e3f0fb] px-3 py-1 text-base font-bold text-[#0b3a63]">{friendlyDate(row.date)}</span>
                    {past && <span className="rounded-full bg-[#eceaf1] px-2.5 py-0.5 text-xs font-semibold text-[#4a4658]">Past</span>}
                  </div>
                  <p className="mt-2 text-base leading-snug font-semibold break-words">{row.course}</p>
                  <p className="text-muted-foreground text-sm">
                    {row.teacher} · <span className="tabular-nums">{formatTime(row.startTime)} – {formatTime(row.endTime)}</span>
                  </p>
                  {row.note && <p className="mt-1 text-sm break-words">{row.note}</p>}

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span
                      className="flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold"
                      style={col ? { backgroundColor: col.tint, color: col.ink } : { backgroundColor: "#FFE9CF", color: "#6B3200" }}
                    >
                      {row.hall ? <HallIcon icon={row.hall.icon} className="size-4" /> : <DoorOpen className="size-4" aria-hidden />}
                      {row.hall ? row.hall.name : "No hall yet"}
                    </span>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      marks {w.opens}–{w.closes}
                    </span>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <Button variant="outline" className="h-11 flex-1 gap-1.5" onClick={() => setEditing(row)}>
                      <Pencil className="size-4" aria-hidden />
                      Edit
                    </Button>
                    {used ? (
                      <Button
                        variant="outline"
                        className="h-11 flex-1 gap-1.5"
                        disabled
                        title={`${row.attendanceCount} attendance record(s) — kept as history`}
                      >
                        <Lock className="size-4" aria-hidden />
                        Used
                      </Button>
                    ) : (
                      <Button variant="outline" className="h-11 flex-1 gap-1.5 text-destructive" onClick={() => setDeleting(row)}>
                        <Trash2 className="size-4" aria-hidden />
                        Delete
                      </Button>
                    )}
                  </div>
                  {used && (
                    <p className="text-muted-foreground mt-1.5 text-xs">
                      {row.attendanceCount} attendance record{row.attendanceCount === 1 ? "" : "s"} marked, so it is kept as history.
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AdditionalDialog
        key={creating ? "create" : "create-closed"}
        open={creating}
        onOpenChange={setCreating}
        onDone={onChanged}
        action={createAction}
        courses={courses}
        halls={halls}
        mode="create"
        today={today}
      />

      <AdditionalDialog
        key={editing ? `edit-${editing.id}` : "edit-closed"}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        onDone={onChanged}
        action={updateAction}
        courses={courses}
        halls={halls}
        mode="edit"
        row={editing}
        today={today}
      />

      <DeleteDialog
        key={deleting ? `del-${deleting.id}` : "del-closed"}
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        onDone={onChanged}
        action={deleteAction}
        row={deleting}
      />
    </div>
  );
}

function AdditionalDialog({
  open,
  onOpenChange,
  onDone,
  action,
  courses,
  halls,
  mode,
  row,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  courses: CourseOption[];
  halls: HallOption[];
  mode: "create" | "edit";
  row?: AdditionalRow | null;
  today: string;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      onDone();
    }
  }, [state.ok, onOpenChange, onDone]);

  const isCreate = mode === "create";
  // See the note in actions.ts: React resets the form once the action resolves.
  const v = state.values;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>
              {isCreate ? "Add additional class" : "Edit additional class"}
            </DialogTitle>
            <DialogDescription>
              A one-off dated session. It inherits the course roster and is never
              billed.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {row && <input type="hidden" name="id" value={row.id} />}

            <CoursePicker
              courses={courses}
              defaultValue={v?.courseId ? Number(v.courseId) : row?.courseId}
            />

            <div className="space-y-2">
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                className="h-11"
                name="date"
                type="date"
                defaultValue={v?.date ?? row?.date ?? today}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="startTime">Start time</Label>
                <Input
                  id="startTime"
                  className="h-11"
                  name="startTime"
                  type="time"
                  defaultValue={v?.startTime ?? row?.startTime ?? ""}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="endTime">End time</Label>
                <Input
                  id="endTime"
                  className="h-11"
                  name="endTime"
                  type="time"
                  defaultValue={v?.endTime ?? row?.endTime ?? ""}
                  required
                />
              </div>
            </div>

            <HallField
              name="hallId"
              label="Hall"
              value={v?.hallId ?? (row?.hall ? String(row.hall.id) : "")}
              halls={halls}
              current={row?.hall}
            />

            <WindowFields
              opensBefore={Number(v?.attendanceOpensBeforeMin ?? row?.attendanceOpensBeforeMin ?? 30)}
              closesBefore={Number(v?.attendanceClosesBeforeMin ?? row?.attendanceClosesBeforeMin ?? 30)}
            />

            <div className="space-y-2">
              <Label htmlFor="note">Note (optional)</Label>
              <Input
                id="note"
                className="h-11"
                name="note"
                defaultValue={v?.note ?? row?.note ?? ""}
                placeholder="e.g. Poya day extra class"
                autoComplete="off"
              />
            </div>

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
              {pending ? "Saving…" : isCreate ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  open,
  onOpenChange,
  onDone,
  action,
  row,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  row?: AdditionalRow | null;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      onDone();
    }
  }, [state.ok, onOpenChange, onDone]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>Delete additional class?</DialogTitle>
            <DialogDescription>
              {row
                ? `${row.date} · ${row.course}. This cannot be undone.`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            {row && <input type="hidden" name="id" value={row.id} />}
            <p className="text-muted-foreground text-sm">
              Deletion is only possible while no attendance has been marked
              against this session. The server checks again before removing it.
            </p>
            {state.error && (
              <p role="alert" className="text-destructive mt-3 text-sm">
                {state.error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" className="h-11" disabled={pending}>
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
