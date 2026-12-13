"use client";

import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  Layers,
  Pencil,
  Plus,
  Power,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildComboFormData,
  comboClashes,
  draftProblem,
  feeCents,
  feeChanges,
  money,
  type ComboDraft,
} from "@/lib/combo-form";

import type {
  ActionState,
  ComboRow,
  CourseOption,
  TeacherOption,
} from "./actions";

const EMPTY: ActionState = { ok: false };

const SELECT_CLASS =
  "border-input bg-background focus-visible:ring-ring h-12 w-full rounded-md border px-3 py-1 text-base shadow-xs focus-visible:ring-2 focus-visible:outline-none";

/** The footer stays in reach at the bottom of a long sheet. */
const FOOTER = "bg-popover sticky -bottom-4 -mx-4 -mb-4 space-y-2 border-t p-3";

const WARN =
  "flex items-start gap-2 rounded-xl border border-[#E8851C] bg-[#FFE9CF] p-3 text-sm text-[#6B3200]";

type Props = {
  initialRows: ComboRow[];
  teachers: TeacherOption[];
  listAction: () => Promise<ComboRow[]>;
  comboCoursePool: () => Promise<CourseOption[]>;
  createAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  updateAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  toggleAction: (formData: FormData) => Promise<void>;
};

export function ComboManager({
  initialRows,
  teachers,
  listAction,
  comboCoursePool,
  createAction,
  updateAction,
  toggleAction,
}: Props) {
  const [rows, setRows] = useState(initialRows);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ComboRow | null>(null);
  const [toggling, setToggling] = useState<ComboRow | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);

  const refresh = useCallback(() => {
    startTransition(async () => setRows(await listAction()));
  }, [listAction]);

  const saved = useCallback(
    (name: string) => {
      setSavedName(name);
      refresh();
    },
    [refresh],
  );

  const active = rows.filter((r) => r.active);
  const off = rows.filter((r) => !r.active);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Combine Payment
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Cheaper fees for students enrolled in every course of a combo.
          </p>
        </div>
        <Button
          onClick={() => {
            setSavedName(null);
            setCreating(true);
          }}
          className="h-11 shrink-0 gap-2"
          disabled={teachers.length === 0}
        >
          <Plus className="size-4" aria-hidden />
          Add combo
        </Button>
      </div>

      {savedName !== null && (
        <p
          role="status"
          className="rounded-xl border border-[#1F8A4C] bg-[#E4F5EA] p-3 text-sm font-medium text-[#0F5130]"
        >
          Saved: {savedName}
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <Layers
            className="text-muted-foreground mx-auto size-8"
            aria-hidden
          />
          <p className="mt-3 font-medium">No combos yet</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Build one per combination you want to offer — Theory+Paper,
            Theory+Paper+Revision, and so on.
          </p>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {active.map((c) => (
              <ComboCard
                key={c.id}
                combo={c}
                rows={rows}
                onEdit={() => setEditing(c)}
                onToggle={() => setToggling(c)}
              />
            ))}
          </ul>
          {off.length > 0 && (
            <details className="rounded-2xl border">
              <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-medium">
                Turned off ({off.length})
              </summary>
              <ul className="space-y-3 p-3 pt-0">
                {off.map((c) => (
                  <ComboCard
                    key={c.id}
                    combo={c}
                    rows={rows}
                    onEdit={() => setEditing(c)}
                    onToggle={() => setToggling(c)}
                  />
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      <ComboDialog
        key={creating ? "create" : "create-closed"}
        open={creating}
        onOpenChange={setCreating}
        onDone={saved}
        action={createAction}
        rows={rows}
        teachers={teachers}
        comboCoursePool={comboCoursePool}
        mode="create"
      />

      <ComboDialog
        key={editing ? `edit-${editing.id}` : "edit-closed"}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        onDone={saved}
        action={updateAction}
        rows={rows}
        teachers={teachers}
        comboCoursePool={comboCoursePool}
        mode="edit"
        row={editing}
      />

      {toggling && (
        <ToggleDialog
          combo={toggling}
          onClose={() => setToggling(null)}
          action={async (fd) => {
            await toggleAction(fd);
            setToggling(null);
            setSavedName(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function ComboCard({
  combo,
  rows,
  onEdit,
  onToggle,
}: {
  combo: ComboRow;
  rows: ComboRow[];
  onEdit: () => void;
  onToggle: () => void;
}) {
  const clashes = combo.active
    ? comboClashes(
        combo.items.map((i) => i.courseId),
        combo.id,
        rows,
      )
    : null;
  const saving =
    (feeCents(combo.defaultTotal) ?? 0) - (feeCents(combo.comboTotal) ?? 0);
  return (
    <li
      className={`overflow-hidden rounded-2xl border bg-white ${combo.active ? "" : "opacity-70"}`}
      style={{
        borderLeft: `8px solid ${combo.active ? "#7c2fd0" : "#c9c6d1"}`,
      }}
    >
      <details>
        <summary className="cursor-pointer p-3">
          <span className="inline-flex w-[calc(100%-1.25rem)] items-start gap-2 align-top">
            <span className="min-w-0 flex-1 text-base font-semibold break-words">
              {combo.name}
            </span>
            {!combo.active && (
              <span className="shrink-0 rounded-full bg-[#eceaf1] px-2.5 py-0.5 text-xs font-semibold text-[#4a4658]">
                Off
              </span>
            )}
          </span>
          <span className="text-muted-foreground block text-sm">
            {combo.teacher} · {combo.items.length} courses
          </span>
          <span className="block tabular-nums">
            <span className="text-lg font-bold">{combo.comboTotal}</span>
            <span className="text-muted-foreground ml-2 text-sm line-through">
              {combo.defaultTotal}
            </span>
          </span>
          {clashes?.shadowedBy && (
            <span className="mt-1 inline-block rounded-full bg-[#FFE9CF] px-2.5 py-0.5 text-xs font-semibold text-[#6B3200]">
              Never charged
            </span>
          )}
        </summary>
        <div className="border-t p-3 pt-1">
          <ul className="divide-y text-sm">
            {combo.items.map((i) => (
              <li key={i.courseId} className="py-2">
                <p className="break-words">{i.course}</p>
                <p className="tabular-nums">
                  <span className="text-muted-foreground line-through">
                    {i.defaultFee}
                  </span>
                  <span className="ml-2 font-semibold">{i.comboFee}</span>
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-1 rounded-xl bg-[#f1e8fb] px-3 py-2 text-[#4a1f7d]">
            <p className="text-xs font-medium">
              All fees together in this combo
            </p>
            <p className="text-xl font-bold tabular-nums">{combo.comboTotal}</p>
            <p className="text-xs tabular-nums">
              Normally {combo.defaultTotal}
              {saving > 0
                ? ` · saves ${money(saving)}`
                : saving < 0
                  ? ` · ${money(-saving)} MORE than normal`
                  : ""}
            </p>
          </div>

          {clashes?.shadowedBy && (
            <p className={`${WARN} mt-2`}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Never charged: “{clashes.shadowedBy}” has the same courses and
                is older, so it is used instead.
              </span>
            </p>
          )}
          {clashes && clashes.shares.length > 0 && (
            <p className="text-muted-foreground mt-2 text-xs">
              Shares a course with{" "}
              {clashes.shares.map((n) => `“${n}”`).join(", ")}. A student who
              fits both gets only one: more courses wins, then the older.
            </p>
          )}

          <div className="mt-3 flex gap-2">
            <Button
              variant="outline"
              className="h-11 flex-1 gap-1.5"
              onClick={onEdit}
            >
              <Pencil className="size-4" aria-hidden />
              Edit
            </Button>
            <Button
              variant="outline"
              className="h-11 flex-1 gap-1.5"
              onClick={onToggle}
            >
              <Power className="size-4" aria-hidden />
              {combo.active ? "Turn off" : "Turn on"}
            </Button>
          </div>
        </div>
      </details>
    </li>
  );
}

/** Turning a combo on or off changes what students are charged, so it asks first. */
function ToggleDialog({
  combo,
  onClose,
  action,
}: {
  combo: ComboRow;
  onClose: () => void;
  action: (fd: FormData) => Promise<void>;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {combo.active ? "Turn off this combo?" : "Turn on this combo?"}
          </DialogTitle>
          <DialogDescription>
            {combo.name}.{" "}
            {combo.active
              ? "From the next payment, this combo's fees are no longer used."
              : "From the next payment, students enrolled in all its courses can get its fees."}{" "}
            Payments already taken do not change.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="flex gap-2">
          <input type="hidden" name="id" value={combo.id} />
          <input
            type="hidden"
            name="active"
            value={combo.active ? "false" : "true"}
          />
          <Button
            type="button"
            variant="outline"
            className="h-12 flex-1"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" className="h-12 flex-1">
            {combo.active ? "Turn off" : "Turn on"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ComboDialog({
  open,
  onOpenChange,
  onDone,
  action,
  rows,
  teachers,
  comboCoursePool,
  mode,
  row,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (name: string) => void;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  rows: ComboRow[];
  teachers: TeacherOption[];
  comboCoursePool: () => Promise<CourseOption[]>;
  mode: "create" | "edit";
  row?: ComboRow | null;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);
  // Everything typed lives here, so a refused save keeps it (nothing is read back from the DOM).
  const [name, setName] = useState(row?.name ?? "");
  const [picked, setPicked] = useState<{ courseId: number; fee: string }[]>(
    () =>
      row?.items.map((i) => ({ courseId: i.courseId, fee: i.comboFee })) ?? [],
  );
  const [listedUnder, setListedUnder] = useState<number | null>(
    row?.teacherId ?? null,
  );
  const [browse, setBrowse] = useState<number | null>(row?.teacherId ?? null);
  const [courses, setCourses] = useState<CourseOption[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  // One request at a time, even if two taps land before the button greys out: a second "create" would make a second combo.
  const sending = useRef(false);
  useEffect(() => {
    sending.current = false;
  }, [state]);

  // One pool: every active course, whoever teaches it.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    comboCoursePool().then(
      (c) => {
        if (!cancelled) setCourses(c);
      },
      () => {
        if (!cancelled) setLoadFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [open, comboCoursePool]);

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      onDone(name.trim());
    }
    // Runs once when the save succeeds; the name is the one that was just saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ok]);

  const isCreate = mode === "create";
  const byId = new Map((courses ?? []).map((c) => [c.id, c]));
  const names = new Map<number, string>([
    ...(row?.items.map((i) => [i.courseId, i.course] as const) ?? []),
    ...(courses ?? []).map((c) => [c.id, c.label] as const),
  ]);
  const normal = new Map<number, string>([
    ...(row?.items.map((i) => [i.courseId, i.defaultFee] as const) ?? []),
    ...(courses ?? []).map((c) => [c.id, c.defaultFee] as const),
  ]);

  // A course that has since been turned off is not in the pool and cannot be saved in a combo: the server only takes active courses.
  const gone =
    courses === null ? [] : picked.filter((i) => !byId.has(i.courseId));
  const keep =
    courses === null ? picked : picked.filter((i) => byId.has(i.courseId));

  const filed =
    listedUnder ??
    (keep[0] ? (byId.get(keep[0].courseId)?.teacherId ?? null) : null);
  const draft: ComboDraft = {
    id: row?.id,
    teacherId: filed,
    name,
    items: keep,
  };
  const problem =
    courses === null ? "Loading the courses…" : draftProblem(draft);

  const comboTotal = keep.reduce((s, i) => s + (feeCents(i.fee) ?? 0), 0);
  const normalTotal = keep.reduce(
    (s, i) => s + (feeCents(normal.get(i.courseId) ?? "") ?? 0),
    0,
  );

  const add = (c: CourseOption) =>
    setPicked((p) =>
      p.some((i) => i.courseId === c.id)
        ? p
        : [...p, { courseId: c.id, fee: c.defaultFee }],
    );
  const remove = (courseId: number) =>
    setPicked((p) => p.filter((i) => i.courseId !== courseId));
  const setFee = (courseId: number, fee: string) =>
    setPicked((p) =>
      p.map((i) => (i.courseId === courseId ? { ...i, fee } : i)),
    );

  function save() {
    const form = buildComboFormData(draft);
    if (form === null || pending || sending.current) return;
    sending.current = true;
    startTransition(() => formAction(form));
  }

  const clashes = comboClashes(
    keep.map((i) => i.courseId),
    row?.id,
    rows,
  );
  const changes = row ? feeChanges(row.items, keep) : [];
  // The select must always be able to SHOW the teacher that will be saved, also one who has since been turned off.
  const teacherChoices =
    filed !== null && !teachers.some((t) => t.id === filed)
      ? [
          ...teachers,
          {
            id: filed,
            name:
              (row?.teacherId === filed
                ? row.teacher
                : (courses ?? []).find((c) => c.teacherId === filed)
                    ?.teacher) ?? `Teacher ${filed}`,
          },
        ]
      : teachers;
  const nothingChanged =
    row !== undefined &&
    row !== null &&
    changes.length === 0 &&
    name === row.name &&
    filed === row.teacherId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {checking
              ? "Check before saving"
              : isCreate
                ? "Add combo"
                : "Edit combo"}
          </DialogTitle>
          <DialogDescription>
            {checking
              ? "Read every amount. Nothing is saved until you press the button below."
              : "Two or more courses at a lower fee."}
          </DialogDescription>
        </DialogHeader>

        {!checking && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">Combo name</Label>
              <Input
                id="name"
                className="h-12 text-base"
                value={name}
                maxLength={150}
                onChange={(e) => setName(e.target.value)}
                placeholder="2027 Chemistry Theory+Paper"
                autoComplete="off"
              />
            </div>

            <section className="space-y-2">
              <h3 className="text-base font-semibold">
                In this combo ({picked.length})
              </h3>
              {picked.length === 0 && (
                <p className="text-muted-foreground rounded-xl border border-dashed p-3 text-sm">
                  Nothing yet. Add courses below.
                </p>
              )}
              <ul className="space-y-2">
                {picked.map((i) => {
                  const removedSoon = courses !== null && !byId.has(i.courseId);
                  const bad = !removedSoon && feeCents(i.fee) === null;
                  return (
                    <li
                      key={i.courseId}
                      className={`rounded-xl border p-3 ${removedSoon ? "border-[#E8851C] bg-[#FFE9CF]" : bad ? "border-destructive" : ""}`}
                    >
                      <p className="text-sm font-semibold break-words">
                        {names.get(i.courseId) ?? `Course ${i.courseId}`}
                      </p>
                      {removedSoon ? (
                        <p className="mt-1 text-sm font-medium text-[#6B3200]">
                          This course is turned off. Saving removes it from the
                          combo.
                        </p>
                      ) : (
                        <>
                          <p className="text-muted-foreground text-xs tabular-nums">
                            Normal fee {normal.get(i.courseId) ?? "…"}
                          </p>
                          <div className="mt-2 flex items-end gap-2">
                            <label className="min-w-0 flex-1 text-xs font-medium">
                              Fee in this combo
                              <Input
                                type="text"
                                inputMode="decimal"
                                className="mt-1 h-12 text-lg font-semibold tabular-nums"
                                value={i.fee}
                                aria-invalid={bad}
                                aria-label={`Combo fee for ${names.get(i.courseId) ?? i.courseId}`}
                                onChange={(e) =>
                                  setFee(i.courseId, e.target.value)
                                }
                              />
                            </label>
                            <Button
                              type="button"
                              variant="outline"
                              className="size-12 shrink-0"
                              aria-label={`Remove ${names.get(i.courseId) ?? i.courseId}`}
                              onClick={() => remove(i.courseId)}
                            >
                              <Trash2 className="size-5" aria-hidden />
                            </Button>
                          </div>
                          {bad && (
                            <p className="text-destructive mt-1 text-xs font-medium">
                              Type a number, for example 2000 or 2000.50.
                            </p>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
              {keep.length > 0 && (
                <p className="bg-muted rounded-xl p-3 text-sm font-semibold tabular-nums">
                  Together {money(comboTotal)}{" "}
                  <span className="text-muted-foreground font-normal">
                    (normally {money(normalTotal)})
                  </span>
                </p>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-base font-semibold">Add courses</h3>
              {loadFailed ? (
                <p role="alert" className="text-destructive text-sm">
                  Couldn’t load the courses. Close this and try again.
                </p>
              ) : courses === null ? (
                <p className="text-muted-foreground text-sm">
                  Loading the courses…
                </p>
              ) : (
                <>
                  <select
                    aria-label="Show courses of teacher"
                    className={SELECT_CLASS}
                    value={browse ?? ""}
                    onChange={(e) =>
                      setBrowse(
                        e.target.value === "" ? null : Number(e.target.value),
                      )
                    }
                  >
                    <option value="">Choose a teacher to see courses…</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {browse !== null && (
                    <ul className="space-y-2">
                      {courses
                        .filter((c) => c.teacherId === browse)
                        .map((c) => {
                          const on = picked.some((i) => i.courseId === c.id);
                          return (
                            <li key={c.id}>
                              <button
                                type="button"
                                disabled={on}
                                onClick={() => add(c)}
                                className="focus-visible:ring-ring flex min-h-14 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none disabled:bg-[#f1e8fb]"
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm font-medium break-words">
                                    {c.label}
                                  </span>
                                  <span className="text-muted-foreground block text-xs tabular-nums">
                                    normal {c.defaultFee}
                                  </span>
                                </span>
                                <span className="text-primary shrink-0 text-sm font-semibold">
                                  {on ? "Added" : "+ Add"}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      {!courses.some((c) => c.teacherId === browse) && (
                        <li className="text-muted-foreground text-sm">
                          This teacher has no active courses.
                        </li>
                      )}
                    </ul>
                  )}
                </>
              )}
            </section>

            <div className={FOOTER}>
              {problem && (
                <p className="text-muted-foreground text-sm">{problem}</p>
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 flex-1"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="h-12 flex-[2] text-base"
                  disabled={problem !== null}
                  onClick={() => setChecking(true)}
                >
                  Check and save
                </Button>
              </div>
            </div>
          </div>
        )}

        {checking && (
          <div className="space-y-4">
            <p className="text-lg font-bold break-words">{name.trim()}</p>

            <div className="space-y-2">
              {keep
                .filter((i) => (feeCents(i.fee) ?? 0) === 0)
                .map((i) => (
                  <Warning key={`free-${i.courseId}`}>
                    {names.get(i.courseId)} will be FREE (0.00) in this combo.
                  </Warning>
                ))}
              {keep
                .filter(
                  (i) =>
                    (feeCents(i.fee) ?? 0) >
                    (feeCents(normal.get(i.courseId) ?? "") ?? Infinity),
                )
                .map((i) => (
                  <Warning key={`high-${i.courseId}`}>
                    {names.get(i.courseId)} is dearer than its normal fee.
                  </Warning>
                ))}
              {[...changes.filter((c) => c.kind === "removed")].map((c) => (
                <Warning key={`gone-${c.courseId}`}>
                  Removed: {names.get(c.courseId) ?? `Course ${c.courseId}`}
                  {gone.some((g) => g.courseId === c.courseId)
                    ? " (the course is turned off)"
                    : ""}
                  .
                </Warning>
              ))}
              {(row ? row.active : true) && clashes.shadowedBy && (
                <Warning>
                  This combo will never be charged: “{clashes.shadowedBy}” has
                  the same courses and is older.
                </Warning>
              )}
              {(row ? row.active : true) && clashes.shares.length > 0 && (
                <Warning>
                  Shares a course with{" "}
                  {clashes.shares.map((n) => `“${n}”`).join(", ")}. A student
                  who fits both gets only one: more courses wins, then the
                  older.
                </Warning>
              )}
            </div>

            <ul className="divide-y rounded-xl border">
              {keep.map((i) => {
                const change = changes.find((c) => c.courseId === i.courseId);
                return (
                  <li key={i.courseId} className="p-3">
                    <p className="text-sm break-words">
                      {names.get(i.courseId)}
                    </p>
                    <p className="mt-1 flex flex-wrap items-baseline gap-x-2 tabular-nums">
                      <span className="text-muted-foreground text-sm line-through">
                        {normal.get(i.courseId)}
                      </span>
                      <span className="text-xl font-bold">
                        {money(feeCents(i.fee) ?? 0)}
                      </span>
                      {change?.kind === "fee" && (
                        <span className="text-xs font-semibold text-[#0b3a63]">
                          was {change.from}
                        </span>
                      )}
                      {change?.kind === "added" && (
                        <span className="text-xs font-semibold text-[#0b3a63]">
                          new
                        </span>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>

            <div className="rounded-xl bg-[#f1e8fb] p-3 text-[#4a1f7d]">
              <p className="text-xs font-medium">Together in this combo</p>
              <p className="text-2xl font-bold tabular-nums">
                {money(comboTotal)}
              </p>
              <p className="text-xs tabular-nums">
                Normally {money(normalTotal)}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="listedUnder">Listed under teacher</Label>
              <select
                id="listedUnder"
                className={SELECT_CLASS}
                value={filed ?? ""}
                onChange={(e) =>
                  setListedUnder(
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              >
                {teacherChoices.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {nothingChanged && (
              <p className="text-muted-foreground text-sm">
                No fee or course is changed.
              </p>
            )}
            <p className="text-muted-foreground text-xs">
              Used from the next payment taken. Payments already taken do not
              change.
            </p>

            <div className={FOOTER}>
              {state.error && !pending && (
                <p
                  role="alert"
                  className="text-destructive text-sm font-medium"
                >
                  {state.error}
                </p>
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-12 flex-1"
                  disabled={pending}
                  onClick={() => setChecking(false)}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  className="h-12 flex-[2] text-base"
                  disabled={pending || problem !== null}
                  onClick={save}
                >
                  {pending
                    ? "Saving…"
                    : isCreate
                      ? "Yes, create it"
                      : "Yes, save it"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className={WARN}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
