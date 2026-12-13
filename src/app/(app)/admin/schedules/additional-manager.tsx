"use client";

import { useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";

import { colomboNow } from "@/lib/colombo-time";
import { DateBox } from "@/components/form-boxes";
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
import { DAY_COLORS, weekdayOf } from "@/lib/day-colors";
import { friendlyDate } from "@/lib/friendly-date";
import { DAY_SHORT } from "@/lib/schedule-time";

import type { ActionState, AdditionalRow, DateRange, HallOption } from "./actions";
import { ClassCard } from "./class-card";
import { CoursePicker, type CourseOption } from "./course-picker";
import { DayFold } from "./day-fold";
import { FormFooter, FormSection, TimeFields } from "./form-parts";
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

  // Grouped by date (the list arrives newest first). Upcoming dates read soonest first; past ones stay newest first.
  const byDate = new Map<string, AdditionalRow[]>();
  for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  const groups = [...byDate.entries()].sort(([a], [b]) => b.localeCompare(a));
  const upcoming = groups.filter(([date]) => date >= today).reverse();
  const past = groups.filter(([date]) => date < today);

  function dateFold(date: string, list: AdditionalRow[], open: boolean) {
    const day = weekdayOf(date);
    return (
      <DayFold key={date} day={day} title={`${date === today ? "Today · " : ""}${friendlyDate(date)}`} count={list.length} open={open}>
        {list.map((row) => {
          const used = row.attendanceCount > 0;
          return (
            <ClassCard
              key={row.id}
              day={day}
              row={row}
              hall={row.hall}
              sub={row.teacher}
              note={[row.note, used ? `${row.attendanceCount} attendance record${row.attendanceCount === 1 ? "" : "s"} marked, so it is kept as history.` : null]
                .filter(Boolean)
                .join(" · ")}
              chip={date < today ? "Past" : undefined}
              dimmed={date < today}
            >
              <Button variant="outline" className="h-11 flex-1 gap-1.5" onClick={() => setEditing(row)}>
                <Pencil className="size-4" aria-hidden />
                Edit
              </Button>
              {used ? (
                <Button variant="outline" className="h-11 flex-1 gap-1.5" disabled>
                  <Lock className="size-4" aria-hidden />
                  Used
                </Button>
              ) : (
                <Button variant="outline" className="h-11 flex-1 gap-1.5 text-destructive" onClick={() => setDeleting(row)}>
                  <Trash2 className="size-4" aria-hidden />
                  Delete
                </Button>
              )}
            </ClassCard>
          );
        })}
      </DayFold>
    );
  }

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
        <div className="space-y-3">
          {/* Same look as the weekly timetable: one fold per date in that weekday's colour, the next date first. */}
          {upcoming.map(([date, list]) => dateFold(date, list, upcoming.length === 1))}
          {upcoming.length === 0 && <p className="text-muted-foreground rounded-2xl border border-dashed p-4 text-center text-sm">No upcoming classes.</p>}
          {past.length > 0 && (
            <details open={upcoming.length === 0} className="rounded-2xl border">
              <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-medium">
                Past classes ({past.reduce((n, [, list]) => n + list.length, 0)})
              </summary>
              <div className="space-y-3 p-3 pt-0">{past.map(([date, list]) => dateFold(date, list, false))}</div>
            </details>
          )}
        </div>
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
            <DialogDescription>One date only. Same students as the course; never billed.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3">
            {row && <input type="hidden" name="id" value={row.id} />}

            <FormSection step={1} title="Class">
              <CoursePicker courses={courses} defaultValue={v?.courseId ? Number(v.courseId) : row?.courseId} />
            </FormSection>

            <FormSection step={2} title="When">
              <DateField value={v?.date ?? row?.date ?? today} />
              <TimeFields start={v?.startTime ?? row?.startTime ?? ""} end={v?.endTime ?? row?.endTime ?? ""} />
            </FormSection>

            <FormSection step={3} title="Where">
              <HallField
                name="hallId"
                label="Hall"
                value={v?.hallId ?? (row?.hall ? String(row.hall.id) : "")}
                halls={halls}
                current={row?.hall}
              />
            </FormSection>

            <div className="space-y-1.5">
              <Label htmlFor="note">Note (optional)</Label>
              <Input id="note" name="note" className="h-12" defaultValue={v?.note ?? row?.note ?? ""} placeholder="e.g. Poya day extra class" autoComplete="off" />
            </div>

            <WindowFields
              opensBefore={Number(v?.attendanceOpensBeforeMin ?? row?.attendanceOpensBeforeMin ?? 30)}
              closesBefore={Number(v?.attendanceClosesBeforeMin ?? row?.attendanceClosesBeforeMin ?? 30)}
            />
          </div>

          <FormFooter error={state.error} pending={pending} submitLabel={isCreate ? "Create" : "Save"} onCancel={() => onOpenChange(false)} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The date, with its weekday shown beside it in that day's colour as it is picked. */
function DateField({ value }: { value: string }) {
  const [date, setDate] = useState(value);
  const col = DAY_COLORS[weekdayOf(date)];
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <DateBox name="date" label="Date" value={date} onChange={setDate} today={colomboNow().date} />
        </div>
        {date && (
          <span className="grid h-12 w-14 shrink-0 place-items-center rounded-xl text-sm font-bold text-white" style={{ backgroundColor: col.solid }}>
            {DAY_SHORT[weekdayOf(date)]}
          </span>
        )}
      </div>
    </div>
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
