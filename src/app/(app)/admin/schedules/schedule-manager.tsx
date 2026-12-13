"use client";

import { useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { DoorOpen, Pencil, Plus, Power } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { hallColor } from "@/lib/hall-colors";
import { HallIcon } from "@/lib/hall-icons";
import {
  DAYS,
  DAY_LABEL,
  attendanceWindow,
  formatTime,
} from "@/lib/schedule-time";

import type { ActionState, HallOption, ScheduleFilters, ScheduleRow } from "./actions";
import { CoursePicker, type CourseOption } from "./course-picker";
import { HallField } from "./hall-field";
import { WindowFields } from "./window-fields";

const EMPTY: ActionState = { ok: false };

const SELECT_CLASS =
  "border-input bg-background focus-visible:ring-ring h-11 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:outline-none";

type Props = {
  initialRows: ScheduleRow[];
  filterArgs: ScheduleFilters;
  courses: CourseOption[];
  halls: HallOption[];
  filters: React.ReactNode;
  listAction: (filters: ScheduleFilters) => Promise<ScheduleRow[]>;
  createAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  updateAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  toggleAction: (formData: FormData) => Promise<void>;
};

export function ScheduleManager({
  initialRows,
  filterArgs,
  courses,
  halls,
  filters,
  listAction,
  createAction,
  updateAction,
  toggleAction,
}: Props) {
  // Seeded from the server render; the parent remounts this on filter change,
  // so no effect is needed to keep it in sync.
  const [rows, setRows] = useState(initialRows);
  const [, startTransition] = useTransition();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ScheduleRow | null>(null);

  // Re-read through the guarded list action after a write, rather than waiting
  // for revalidation to reach a remote database.
  const onChanged = useCallback(() => {
    startTransition(async () => setRows(await listAction(filterArgs)));
  }, [listAction, filterArgs]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          {rows.filter((r) => r.active).length} active of {rows.length}
        </p>
        <Button
          onClick={() => setCreating(true)}
          className="h-11 gap-2"
          disabled={courses.length === 0}
        >
          <Plus className="size-4" aria-hidden />
          Add schedule
        </Button>
      </div>

      {courses.length === 0 && (
        <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-sm">
          There are no active courses to schedule. Create one under Setup →
          Classes / Courses first.
        </p>
      )}

      {filters}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">No schedules yet</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Create one so attendance has a timetable to match against.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* One fold per weekday (Monday first), each with its classes in time order. The list already arrives sorted that way. */}
          {DAYS.map((d) => {
            const dayRows = rows.filter((r) => r.dayOfWeek === d);
            if (dayRows.length === 0) return null;
            return (
              <details key={d} open={rows.every((r) => r.dayOfWeek === d)} className="rounded-2xl border bg-white">
                <summary className="flex min-h-14 cursor-pointer items-center gap-3 px-3">
                  <span className="min-w-0 flex-1 text-base font-semibold">{DAY_LABEL[d]}</span>
                  <span className="rounded-full bg-[#f1e8fb] px-2.5 py-0.5 text-sm font-semibold text-[#4a1f7d]">
                    {dayRows.length} {dayRows.length === 1 ? "class" : "classes"}
                  </span>
                </summary>
                <ul className="space-y-3 p-3 pt-1">
                  {dayRows.map((row) => (
                    <ScheduleCard
                      key={row.id}
                      row={row}
                      onEdit={() => setEditing(row)}
                      toggleAction={async (fd) => {
                        await toggleAction(fd);
                        onChanged();
                      }}
                    />
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      )}

      <ScheduleDialog
        key={creating ? "create" : "create-closed"}
        open={creating}
        onOpenChange={setCreating}
        onDone={onChanged}
        action={createAction}
        courses={courses}
        halls={halls}
        mode="create"
      />

      <ScheduleDialog
        key={editing ? `edit-${editing.id}` : "edit-closed"}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        onDone={onChanged}
        action={updateAction}
        courses={courses}
        halls={halls}
        mode="edit"
        row={editing}
      />
    </div>
  );
}

function ScheduleDialog({
  open,
  onOpenChange,
  onDone,
  action,
  courses,
  halls,
  mode,
  row,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  courses: CourseOption[];
  halls: HallOption[];
  mode: "create" | "edit";
  row?: ScheduleRow | null;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      onDone();
    }
  }, [state.ok, onOpenChange, onDone]);

  const isCreate = mode === "create";
  // React resets the form after the action resolves, so defaults must reflect
  // the rejected submission — otherwise a validation error clears the user's work.
  const v = state.values;

  /**
   * `defaultValue` on a <select> is only honoured at mount, so React's
   * post-action form reset drops the selection back to the placeholder — and
   * because that placeholder is `disabled`, the browser then omits `dayOfWeek`
   * from the submission entirely and every retry fails.
   *
   * Keying these two on the echoed value remounts them with the right default
   * after a rejected submit, which fixes it without making them controlled.
   */
  const dayDefault = v?.dayOfWeek ?? row?.dayOfWeek ?? "";
  const activeDefault = v ? v.active === "on" : row ? row.active : true;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>{isCreate ? "Add schedule" : "Edit schedule"}</DialogTitle>
            <DialogDescription>
              A recurring weekly session. The same course can run on several days.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {row && <input type="hidden" name="id" value={row.id} />}

            <CoursePicker
              courses={courses}
              defaultValue={v?.courseId ? Number(v.courseId) : row?.courseId}
            />

            <div className="space-y-2">
              <Label htmlFor="dayOfWeek">Day of week</Label>
              <select
                key={`day-${dayDefault}`}
                id="dayOfWeek"
                name="dayOfWeek"
                className={SELECT_CLASS}
                defaultValue={dayDefault}
                required
              >
                <option value="" disabled>
                  Select day…
                </option>
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {DAY_LABEL[d]}
                  </option>
                ))}
              </select>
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
              name="defaultHallId"
              label="Default hall"
              value={v?.defaultHallId ?? (row?.defaultHall ? String(row.defaultHall.id) : "")}
              halls={halls}
              current={row?.defaultHall}
            />

            <WindowFields
              opensBefore={Number(v?.attendanceOpensBeforeMin ?? row?.attendanceOpensBeforeMin ?? 30)}
              closesBefore={Number(v?.attendanceClosesBeforeMin ?? row?.attendanceClosesBeforeMin ?? 30)}
            />

            <div className="flex items-center gap-2">
              <Checkbox
                key={`active-${activeDefault}`}
                id="active"
                name="active"
                defaultChecked={activeDefault}
              />
              <Label htmlFor="active" className="min-h-11 flex-1 font-normal">
                Active
              </Label>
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

function ScheduleCard({
  row,
  onEdit,
  toggleAction,
}: {
  row: ScheduleRow;
  onEdit: () => void;
  toggleAction: (formData: FormData) => Promise<void>;
}) {
  const w = attendanceWindow(row);
  const col = row.defaultHall ? hallColor(row.defaultHall.id) : null;
  return (
    <li
      className={`overflow-hidden rounded-2xl border bg-white ${row.active ? "" : "opacity-70"}`}
      style={{ borderLeft: `8px solid ${row.active ? (col ? col.solid : "#E8851C") : "#c9c6d1"}` }}
    >
      <div className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#f1e8fb] px-3 py-1 text-base font-bold text-[#4a1f7d] tabular-nums">
            {formatTime(row.startTime)} – {formatTime(row.endTime)}
          </span>
          {!row.active && <span className="rounded-full bg-[#eceaf1] px-2.5 py-0.5 text-xs font-semibold text-[#4a4658]">Off</span>}
        </div>
        <p className="mt-2 text-base leading-snug font-semibold break-words">{row.course}</p>
        <p className="text-muted-foreground text-sm">
          {row.teacher} · {row.grade}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span
            className="flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold"
            style={col ? { backgroundColor: col.tint, color: col.ink } : { backgroundColor: "#FFE9CF", color: "#6B3200" }}
          >
            {row.defaultHall ? <HallIcon icon={row.defaultHall.icon} className="size-4" /> : <DoorOpen className="size-4" aria-hidden />}
            {row.defaultHall ? row.defaultHall.name : "No hall yet"}
          </span>
          {/* The attendance window this row implies, so staff can sanity-check the offsets without opening the form. */}
          <span className="text-muted-foreground text-xs tabular-nums">
            marks {w.opens}–{w.closes}
          </span>
        </div>

        <div className="mt-3 flex gap-2">
          <Button variant="outline" className="h-11 flex-1 gap-1.5" onClick={onEdit}>
            <Pencil className="size-4" aria-hidden />
            Edit
          </Button>
          <form action={toggleAction} className="flex-1">
            <input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="active" value={row.active ? "false" : "true"} />
            <Button variant="outline" type="submit" className="h-11 w-full gap-1.5">
              <Power className="size-4" aria-hidden />
              {row.active ? "Turn off" : "Turn on"}
            </Button>
          </form>
        </div>
      </div>
    </li>
  );
}
