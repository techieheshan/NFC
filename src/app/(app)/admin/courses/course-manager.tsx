"use client";

import { useActionState, useEffect, useState } from "react";
import { Pencil, Plus, Power } from "lucide-react";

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
import { hallColor } from "@/lib/hall-colors";

import type { ActionState } from "./actions";

export type Option = { id: number; label: string };

export type CourseRow = {
  id: number;
  /** Typed name, or null when the display name is derived. */
  name: string | null;
  displayName: string;
  teacherId: number;
  subjectId: number;
  gradeId: number;
  streamId: number;
  classTypeId: number;
  teacher: string;
  subject: string;
  grade: string;
  stream: string;
  classType: string;
  defaultFee: string;
  instituteSharePercent: string;
  instituteFee: string;
  active: boolean;
};

export type CourseOptions = {
  teachers: Option[];
  subjects: Option[];
  grades: Option[];
  streams: Option[];
  classTypes: Option[];
};

const EMPTY: ActionState = { ok: false };

const SELECT_CLASS =
  "border-input bg-background focus-visible:ring-ring h-11 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50";

type Props = {
  rows: CourseRow[];
  options: CourseOptions;
  /** Parsed from the `institute_share_presets` Setting — never hardcoded. */
  sharePresets: number[];
  /** Server-rendered filter form, slotted under the heading. */
  filters?: React.ReactNode;
  createAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  updateAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  toggleAction: (formData: FormData) => Promise<void>;
};

export function CourseManager({
  rows,
  options,
  sharePresets,
  filters,
  createAction,
  updateAction,
  toggleAction,
}: Props) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CourseRow | null>(null);

  const canCreate =
    options.teachers.length > 0 &&
    options.subjects.length > 0 &&
    options.grades.length > 0 &&
    options.streams.length > 0 &&
    options.classTypes.length > 0;

  // Active courses grouped under their teacher (A to Z); turned-off ones sit in a fold at the end. Worked out from the rows on every render.
  const on = rows.filter((r) => r.active);
  const off = rows.filter((r) => !r.active);
  const groups = [...new Map(on.map((r) => [r.teacherId, r.teacher])).entries()]
    .map(([teacherId, teacher]) => ({ teacherId, teacher, rows: on.filter((r) => r.teacherId === teacherId) }))
    .sort((x, y) => x.teacher.localeCompare(y.teacher));

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Classes / Courses
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {rows.filter((r) => r.active).length} active of {rows.length}
          </p>
        </div>
        <Button
          onClick={() => setCreating(true)}
          className="h-11 shrink-0 gap-2"
          disabled={!canCreate}
        >
          <Plus className="size-4" aria-hidden />
          Add course
        </Button>
      </div>

      {!canCreate && (
        <p className="bg-secondary text-secondary-foreground rounded-lg px-4 py-3 text-sm">
          A course needs at least one active teacher, subject, grade, stream and
          class type. Add the missing ones first.
        </p>
      )}

      {filters}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">No courses yet</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Create one so students have something to enrol into.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <details key={g.teacherId} open={groups.length === 1} className="rounded-2xl border bg-white">
              <summary className="flex min-h-14 cursor-pointer items-center gap-3 px-3">
                <span className="size-4 shrink-0 rounded-full" style={{ backgroundColor: hallColor(g.teacherId).solid }} aria-hidden />
                <span className="min-w-0 flex-1 text-base font-semibold break-words">{g.teacher}</span>
                <span className="rounded-full bg-[#f1e8fb] px-2.5 py-0.5 text-sm font-semibold text-[#4a1f7d]">
                  {g.rows.length} {g.rows.length === 1 ? "course" : "courses"}
                </span>
              </summary>
              <ul className="space-y-3 p-3 pt-1">
                {g.rows.map((row) => (
                  <CourseCard key={row.id} row={row} onEdit={() => setEditing(row)} toggleAction={toggleAction} />
                ))}
              </ul>
            </details>
          ))}

          {off.length > 0 && (
            <details className="rounded-2xl border">
              <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-medium">Turned off ({off.length})</summary>
              <ul className="space-y-3 p-3 pt-0">
                {off.map((row) => (
                  <CourseCard key={row.id} row={row} onEdit={() => setEditing(row)} toggleAction={toggleAction} />
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <CourseDialog
        key={creating ? "create" : "create-closed"}
        open={creating}
        onOpenChange={setCreating}
        action={createAction}
        options={options}
        sharePresets={sharePresets}
        mode="create"
      />

      <CourseDialog
        key={editing ? `edit-${editing.id}` : "edit-closed"}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        action={updateAction}
        options={options}
        sharePresets={sharePresets}
        mode="edit"
        row={editing}
      />
    </div>
  );
}

function CourseDialog({
  open,
  onOpenChange,
  action,
  options,
  sharePresets,
  mode,
  row,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  options: CourseOptions;
  sharePresets: number[];
  mode: "create" | "edit";
  row?: CourseRow | null;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);

  // An existing course whose share isn't one of the presets opens in custom
  // mode, so editing it never silently snaps the value to a preset.
  const existingShare = row ? Number(row.instituteSharePercent) : null;
  const startsCustom =
    existingShare !== null && !sharePresets.includes(existingShare);

  const [custom, setCustom] = useState(startsCustom || sharePresets.length === 0);
  const [preset, setPreset] = useState(
    existingShare !== null && !startsCustom
      ? String(existingShare)
      : sharePresets.length > 0
        ? String(sharePresets[0])
        : "",
  );

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const isCreate = mode === "create";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>{isCreate ? "Add course" : "Edit course"}</DialogTitle>
            <DialogDescription>
              A course is one teacher, subject, grade and class type — the unit
              students enrol into.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {row && <input type="hidden" name="id" value={row.id} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                name="teacherId"
                label="Teacher"
                options={options.teachers}
                defaultValue={row?.teacherId}
              />
              <SelectField
                name="subjectId"
                label="Subject"
                options={options.subjects}
                defaultValue={row?.subjectId}
              />
              <SelectField
                name="gradeId"
                label="Grade"
                options={options.grades}
                defaultValue={row?.gradeId}
              />
              <SelectField
                name="streamId"
                label="Stream"
                options={options.streams}
                defaultValue={row?.streamId}
              />
              <SelectField
                name="classTypeId"
                label="Class type"
                options={options.classTypes}
                defaultValue={row?.classTypeId}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="defaultFee">Default fee</Label>
                <Input
                  id="defaultFee"
                  className="h-11"
                  inputMode="decimal"
                  name="defaultFee"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={row?.defaultFee ?? "0.00"}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="instituteFee">Institute fee</Label>
                <Input
                  id="instituteFee"
                  className="h-11"
                  name="instituteFee"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={row?.instituteFee ?? "0.00"}
                />
                <p className="text-muted-foreground text-xs">
                  Usually 0. Flat charge on top of the share.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sharePreset">Institute share %</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  id="sharePreset"
                  className={SELECT_CLASS}
                  value={custom ? "custom" : preset}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next === "custom") {
                      setCustom(true);
                    } else {
                      setCustom(false);
                      setPreset(next);
                    }
                  }}
                >
                  {sharePresets.map((p) => (
                    <option key={p} value={String(p)}>
                      {p}%
                    </option>
                  ))}
                  <option value="custom">Custom…</option>
                </select>

                {custom ? (
                  <Input
                    name="instituteSharePercent"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    placeholder="0 – 100"
                    defaultValue={startsCustom ? row?.instituteSharePercent : ""}
                    aria-label="Custom institute share percentage"
                    required
                  />
                ) : (
                  <input
                    type="hidden"
                    name="instituteSharePercent"
                    value={preset}
                  />
                )}
              </div>
              {sharePresets.length === 0 && (
                <p className="text-muted-foreground text-xs">
                  No presets configured in Settings — enter a value.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="name">Display name (optional)</Label>
              <Input
                id="name"
                  className="h-11"
                name="name"
                defaultValue={row?.name ?? ""}
                placeholder={row?.displayName ?? "Composed automatically if blank"}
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
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => onOpenChange(false)}
            >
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

function SelectField({
  name,
  label,
  options,
  defaultValue,
}: {
  name: string;
  label: string;
  options: Option[];
  defaultValue?: number;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <select
        id={name}
        name={name}
        className={SELECT_CLASS}
        defaultValue={defaultValue ?? ""}
        required
      >
        <option value="" disabled>
          Select {label.toLowerCase()}…
        </option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function CourseCard({
  row,
  onEdit,
  toggleAction,
}: {
  row: CourseRow;
  onEdit: () => void;
  toggleAction: (formData: FormData) => Promise<void>;
}) {
  const col = hallColor(row.teacherId);
  const hasInstituteFee = Number(row.instituteFee) > 0;
  return (
    <li
      className={`overflow-hidden rounded-2xl border bg-white ${row.active ? "" : "opacity-70"}`}
      style={{ borderLeft: `8px solid ${row.active ? col.solid : "#c9c6d1"}` }}
    >
      <div className="p-3">
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-base leading-snug font-semibold break-words">{row.displayName}</p>
          {!row.active && <span className="shrink-0 rounded-full bg-[#eceaf1] px-2.5 py-0.5 text-xs font-semibold text-[#4a4658]">Off</span>}
        </div>
        <p className="text-muted-foreground mt-0.5 text-sm">
          {row.subject} · {row.grade} · {row.stream} · {row.classType}
        </p>

        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl px-3 py-2" style={{ backgroundColor: col.tint, color: col.ink }}>
            <dt className="text-xs font-medium opacity-80">Class fee</dt>
            <dd className="text-lg font-bold tabular-nums">{row.defaultFee}</dd>
          </div>
          <div className="rounded-xl bg-[#f1e8fb] px-3 py-2 text-[#4a1f7d]">
            <dt className="text-xs font-medium opacity-80">Institute share</dt>
            <dd className="text-lg font-bold tabular-nums">{row.instituteSharePercent}%</dd>
          </div>
          {hasInstituteFee && (
            <div className="col-span-2 rounded-xl bg-[#e3f0fb] px-3 py-2 text-[#0b3a63]">
              <dt className="text-xs font-medium opacity-80">Plus a flat institute fee</dt>
              <dd className="font-bold tabular-nums">{row.instituteFee}</dd>
            </div>
          )}
        </dl>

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
