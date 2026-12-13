"use client";

import { useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { Pencil, Plus, Power } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { DAYS } from "@/lib/schedule-time";

import type { ActionState, HallOption, ScheduleFilters, ScheduleRow } from "./actions";
import { ClassCard } from "./class-card";
import { CoursePicker, type CourseOption } from "./course-picker";
import { DayFold } from "./day-fold";
import { DayChips, FormFooter, FormSection, TimeFields } from "./form-parts";
import { HallField } from "./hall-field";
import { WindowFields } from "./window-fields";

const EMPTY: ActionState = { ok: false };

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
              <DayFold key={d} day={d} count={dayRows.length} open={rows.every((r) => r.dayOfWeek === d)}>
                {dayRows.map((row) => (
                  <ClassCard
                    key={row.id}
                    day={row.dayOfWeek}
                    row={row}
                    hall={row.defaultHall}
                    sub={`${row.teacher} · ${row.grade}`}
                    chip={row.active ? undefined : "Off"}
                    dimmed={!row.active}
                  >
                    <Button variant="outline" className="h-11 flex-1 gap-1.5" onClick={() => setEditing(row)}>
                      <Pencil className="size-4" aria-hidden />
                      Edit
                    </Button>
                    <form
                      action={async (fd) => {
                        await toggleAction(fd);
                        onChanged();
                      }}
                      className="flex-1"
                    >
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="active" value={row.active ? "false" : "true"} />
                      <Button variant="outline" type="submit" className="h-11 w-full gap-1.5">
                        <Power className="size-4" aria-hidden />
                        {row.active ? "Turn off" : "Turn on"}
                      </Button>
                    </form>
                  </ClassCard>
                ))}
              </DayFold>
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

  const dayDefault = v?.dayOfWeek ?? row?.dayOfWeek ?? "";
  const activeDefault = v ? v.active === "on" : row ? row.active : true;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>{isCreate ? "Add schedule" : "Edit schedule"}</DialogTitle>
            <DialogDescription>Every week, same day and time.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3">
            {row && <input type="hidden" name="id" value={row.id} />}

            <FormSection step={1} title="Class">
              <CoursePicker courses={courses} defaultValue={v?.courseId ? Number(v.courseId) : row?.courseId} />
            </FormSection>

            <FormSection step={2} title="When">
              <DayChips value={dayDefault} />
              <TimeFields start={v?.startTime ?? row?.startTime ?? ""} end={v?.endTime ?? row?.endTime ?? ""} />
            </FormSection>

            <FormSection step={3} title="Where">
              <HallField
                name="defaultHallId"
                label="Usual hall"
                value={v?.defaultHallId ?? (row?.defaultHall ? String(row.defaultHall.id) : "")}
                halls={halls}
                current={row?.defaultHall}
              />
            </FormSection>

            <WindowFields
              opensBefore={Number(v?.attendanceOpensBeforeMin ?? row?.attendanceOpensBeforeMin ?? 30)}
              closesBefore={Number(v?.attendanceClosesBeforeMin ?? row?.attendanceClosesBeforeMin ?? 30)}
            />

            <Label htmlFor="active" className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border px-3 text-base font-semibold">
              <Checkbox key={`active-${activeDefault}`} id="active" name="active" className="size-6" defaultChecked={activeDefault} />
              Active (on the timetable)
            </Label>
          </div>

          <FormFooter error={state.error} pending={pending} submitLabel={isCreate ? "Create" : "Save"} onCancel={() => onOpenChange(false)} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
