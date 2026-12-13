"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Plus, RotateCcw, X } from "lucide-react";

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
import { buildComboFormData, comboClashes, draftProblem, feeCents, feeChanges, money, type ComboDraft } from "@/lib/combo-form";
import { accentColor } from "@/lib/day-colors";

import type { ActionState, ComboRow, CourseOption, TeacherOption } from "./actions";
import { CourseChooser } from "./course-chooser";
import { Warning } from "./warning";

const EMPTY: ActionState = { ok: false };

/** The footer stays in reach at the bottom of the sheet. */
const FOOTER = "bg-popover sticky -bottom-4 -mx-4 mt-auto -mb-4 space-y-2 border-t p-3";

type View = "form" | "courses" | "check";

/**
 * Add or edit a combo, in three screens of one full-height sheet: the form, "add courses", and a check of every amount before saving.
 *
 * MONEY. The request is built only by `buildComboFormData` (lib/combo-form.ts). Nothing is saved until "Yes, …" on the check screen.
 * Tapping outside does not close the sheet, and Cancel asks first when something has changed, so typed fees are not lost by accident.
 */
export function ComboDialog({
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
    () => row?.items.map((i) => ({ courseId: i.courseId, fee: i.comboFee })) ?? [],
  );
  const [listedUnder, setListedUnder] = useState<number | null>(row?.teacherId ?? null);
  const [courses, setCourses] = useState<CourseOption[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [view, setView] = useState<View>("form");
  const [discarding, setDiscarding] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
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
  const original = new Map(row?.items.map((i) => [i.courseId, i]) ?? []);
  const byId = new Map((courses ?? []).map((c) => [c.id, c]));
  const nameOf = (id: number) => byId.get(id)?.label ?? original.get(id)?.course ?? `Course ${id}`;
  const normalOf = (id: number) => byId.get(id)?.defaultFee ?? original.get(id)?.defaultFee ?? "";

  // A course that has since been turned off is not in the pool and cannot be saved in a combo: the server only takes active courses.
  const gone = courses === null ? [] : picked.filter((i) => !byId.has(i.courseId));
  const keep = courses === null ? picked : picked.filter((i) => byId.has(i.courseId));
  const removed = row?.items.filter((i) => !picked.some((p) => p.courseId === i.courseId)) ?? [];

  const filed = listedUnder ?? (keep[0] ? (byId.get(keep[0].courseId)?.teacherId ?? null) : null);
  const draft: ComboDraft = { id: row?.id, teacherId: filed, name, items: keep };
  const problem = courses === null ? "Loading the courses…" : draftProblem(draft);

  const comboTotal = keep.reduce((s, i) => s + (feeCents(i.fee) ?? 0), 0);
  const normalTotal = keep.reduce((s, i) => s + (feeCents(normalOf(i.courseId)) ?? 0), 0);
  const changes = row ? feeChanges(row.items, keep) : [];
  const dirty = row
    ? changes.length > 0 || name !== row.name || filed !== row.teacherId
    : picked.length > 0 || name !== "";

  function go(next: View) {
    setView(next);
    setDiscarding(false);
    sheet.current?.scrollTo(0, 0);
  }

  // A course that was already in the combo comes back with ITS OWN fee, not the normal one.
  const toggle = (c: CourseOption) =>
    setPicked((p) =>
      p.some((i) => i.courseId === c.id)
        ? p.filter((i) => i.courseId !== c.id)
        : [...p, { courseId: c.id, fee: original.get(c.id)?.comboFee ?? c.defaultFee }],
    );
  const remove = (courseId: number) => setPicked((p) => p.filter((i) => i.courseId !== courseId));
  const putBack = (courseId: number) =>
    setPicked((p) => {
      const was = original.get(courseId);
      if (!was || p.some((i) => i.courseId === courseId)) return p;
      const at = Math.min(row!.items.findIndex((i) => i.courseId === courseId), p.length);
      return [...p.slice(0, at), { courseId, fee: was.comboFee }, ...p.slice(at)];
    });
  const setFee = (courseId: number, fee: string) => setPicked((p) => p.map((i) => (i.courseId === courseId ? { ...i, fee } : i)));

  function save() {
    const form = buildComboFormData(draft);
    if (form === null || pending || sending.current) return;
    sending.current = true;
    startTransition(() => formAction(form));
  }

  const clashes = comboClashes(keep.map((i) => i.courseId), row?.id, rows);
  const live = row ? row.active : true;
  // The select must always be able to SHOW the teacher that will be saved, also one who has since been turned off.
  const teacherChoices =
    filed !== null && !teachers.some((t) => t.id === filed)
      ? [
          ...teachers,
          {
            id: filed,
            name:
              (row?.teacherId === filed ? row.teacher : (courses ?? []).find((c) => c.teacherId === filed)?.teacher) ??
              `Teacher ${filed}`,
          },
        ]
      : teachers;

  const title = view === "courses" ? "Add courses" : view === "check" ? "Check before saving" : isCreate ? "New combo" : "Edit combo";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={sheet}
        showCloseButton={false}
        className="flex h-full flex-col sm:max-w-lg"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          if (view !== "form") go("form");
          else if (!dirty) onOpenChange(false);
          else setDiscarding(true);
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-xl">{title}</DialogTitle>
          <DialogDescription>
            {view === "courses"
              ? "Tap a course to add or remove it."
              : view === "check"
                ? "Read every amount. Nothing is saved until you press the button below."
                : "Two or more courses at a lower fee."}
          </DialogDescription>
        </DialogHeader>

        {view === "courses" && courses !== null && (
          <CourseChooser courses={courses} teachers={teachers} picked={new Set(picked.map((i) => i.courseId))} onToggle={toggle} onDone={() => go("form")} />
        )}

        {view === "form" && (
          <div className="flex flex-1 flex-col gap-3">
            <h3 className="text-base font-semibold">Courses and fees</h3>

            <ul className="space-y-3">
              {picked.map((i) => {
                const off = courses !== null && !byId.has(i.courseId);
                const cents = feeCents(i.fee);
                const normal = feeCents(normalOf(i.courseId));
                const was = original.get(i.courseId)?.comboFee;
                const changed = was !== undefined && feeCents(was) !== cents;
                const col = accentColor(byId.get(i.courseId)?.teacherId ?? i.courseId);
                return (
                  <li
                    key={i.courseId}
                    className={`overflow-hidden rounded-2xl border ${off ? "border-[#E8851C] bg-[#FFE9CF]" : cents === null ? "border-destructive" : ""}`}
                    style={off ? undefined : { borderLeft: `8px solid ${col.solid}` }}
                  >
                    <div className="space-y-2 p-3">
                      <div className="flex items-start gap-2">
                        <p className="min-w-0 flex-1 text-sm leading-snug font-semibold break-words">{nameOf(i.courseId)}</p>
                        {!off && (
                          <Button type="button" variant="outline" className="size-11 shrink-0" aria-label={`Remove ${nameOf(i.courseId)}`} onClick={() => remove(i.courseId)}>
                            <X className="size-5" aria-hidden />
                          </Button>
                        )}
                      </div>
                      {off ? (
                        <p className="text-sm font-medium text-[#6B3200]">This course is turned off. Saving removes it from the combo.</p>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 items-end gap-2">
                            <div className="bg-muted rounded-xl px-3 py-2">
                              <p className="text-muted-foreground text-xs font-medium">Normal fee</p>
                              <p className="text-lg font-semibold tabular-nums">{normalOf(i.courseId) || "…"}</p>
                            </div>
                            <label className="min-w-0 text-xs font-semibold">
                              Fee in this combo
                              <Input
                                type="text"
                                inputMode="decimal"
                                className="border-primary mt-1 h-12 border-2 text-xl font-bold tabular-nums"
                                value={i.fee}
                                aria-invalid={cents === null}
                                aria-label={`Combo fee for ${nameOf(i.courseId)}`}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => setFee(i.courseId, e.target.value)}
                              />
                            </label>
                          </div>
                          <p className="text-sm font-medium tabular-nums" aria-live="polite">
                            {cents === null ? (
                              <span className="text-destructive">Type a number, for example 2000 or 2000.50.</span>
                            ) : normal === null ? null : cents === 0 ? (
                              <span className="text-[#8a4b00]">FREE in this combo</span>
                            ) : cents < normal ? (
                              <span className="text-[#0F5130]">Saves {money(normal - cents)}</span>
                            ) : cents > normal ? (
                              <span className="text-[#8a4b00]">{money(cents - normal)} MORE than normal</span>
                            ) : (
                              <span className="text-muted-foreground">Same as the normal fee</span>
                            )}
                          </p>
                          {changed && (
                            <div className="flex items-center gap-2 rounded-xl bg-[#e3f0fb] p-2 text-[#0b3a63]">
                              <span className="min-w-0 flex-1 px-1 text-sm font-medium tabular-nums">Changed. It was {was}.</span>
                              <Button type="button" variant="outline" className="h-11 gap-1.5 bg-white" onClick={() => setFee(i.courseId, was)}>
                                <RotateCcw className="size-4" aria-hidden />
                                Undo
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}

              {removed.map((i) => (
                <li key={i.courseId} className="flex items-center gap-2 rounded-2xl border border-dashed p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-muted-foreground text-sm break-words line-through">{i.course}</p>
                    <p className="text-sm font-semibold text-[#6B3200] tabular-nums">Removed (was {i.comboFee})</p>
                  </div>
                  {(courses === null || byId.has(i.courseId)) && (
                    <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => putBack(i.courseId)}>
                      Put back
                    </Button>
                  )}
                </li>
              ))}
            </ul>

            {loadFailed ? (
              <p role="alert" className="text-destructive text-sm">
                Couldn’t load the courses. Close this and try again.
              </p>
            ) : (
              <button
                type="button"
                disabled={courses === null}
                onClick={() => go("courses")}
                className="border-primary text-primary focus-visible:ring-ring flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-base font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
              >
                <Plus className="size-5" aria-hidden />
                {courses === null ? "Loading the courses…" : picked.length === 0 ? "Add courses" : "Add or remove courses"}
              </button>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-base font-semibold">
                Combo name
              </Label>
              <Input id="name" className="h-12 text-base" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} placeholder="2027 Chemistry Theory+Paper" autoComplete="off" />
            </div>

            <div className={FOOTER}>
              {keep.length > 0 && (
                <p className="text-sm tabular-nums">
                  Together <span className="text-lg font-bold">{money(comboTotal)}</span>{" "}
                  <span className="text-muted-foreground">normally {money(normalTotal)}</span>
                </p>
              )}
              {discarding ? (
                <>
                  <p role="alert" className="text-sm font-semibold text-[#6B3200]">
                    Leave without saving your changes?
                  </p>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => onOpenChange(false)}>
                      Yes, leave
                    </Button>
                    <Button type="button" className="h-12 flex-[2]" onClick={() => setDiscarding(false)}>
                      Keep editing
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  {problem && <p className="text-muted-foreground text-sm">{problem}</p>}
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => (dirty ? setDiscarding(true) : onOpenChange(false))}>
                      Cancel
                    </Button>
                    <Button type="button" className="h-12 flex-[2] text-base" disabled={problem !== null} onClick={() => go("check")}>
                      Check and save
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {view === "check" && (
          <div className="flex flex-1 flex-col gap-3">
            <p className="text-lg font-bold break-words">{name.trim()}</p>

            {keep.filter((i) => feeCents(i.fee) === 0).map((i) => (
              <Warning key={`free-${i.courseId}`}>{nameOf(i.courseId)} will be FREE (0.00) in this combo.</Warning>
            ))}
            {keep.filter((i) => (feeCents(i.fee) ?? 0) > (feeCents(normalOf(i.courseId)) ?? Infinity)).map((i) => (
              <Warning key={`high-${i.courseId}`}>{nameOf(i.courseId)} is dearer than its normal fee.</Warning>
            ))}
            {changes.filter((c) => c.kind === "removed").map((c) => (
              <Warning key={`gone-${c.courseId}`}>
                Removed: {nameOf(c.courseId)}
                {gone.some((g) => g.courseId === c.courseId) ? " (the course is turned off)" : ""}.
              </Warning>
            ))}
            {live && clashes.shadowedBy && <Warning>This combo will never be charged: “{clashes.shadowedBy}” has the same courses and is older.</Warning>}
            {live && clashes.shares.length > 0 && (
              <Warning>
                Shares a course with {clashes.shares.map((n) => `“${n}”`).join(", ")}. A student who fits both gets only one: more courses
                wins, then the older.
              </Warning>
            )}

            <ul className="divide-y rounded-2xl border">
              {keep.map((i) => {
                const change = changes.find((c) => c.courseId === i.courseId);
                return (
                  <li key={i.courseId} className="p-3">
                    <p className="text-sm break-words">{nameOf(i.courseId)}</p>
                    <p className="mt-1 flex flex-wrap items-baseline gap-x-2 tabular-nums">
                      <span className="text-muted-foreground text-sm line-through">{normalOf(i.courseId)}</span>
                      <span className="text-xl font-bold">{money(feeCents(i.fee) ?? 0)}</span>
                      {change?.kind === "fee" && <span className="text-xs font-semibold text-[#0b3a63]">was {change.from}</span>}
                      {change?.kind === "added" && <span className="text-xs font-semibold text-[#0b3a63]">new</span>}
                    </p>
                  </li>
                );
              })}
            </ul>

            <div className="rounded-2xl bg-[#f1e8fb] p-3 text-[#4a1f7d]">
              <p className="text-xs font-medium">Together in this combo</p>
              <p className="text-2xl font-bold tabular-nums">{money(comboTotal)}</p>
              <p className="text-xs tabular-nums">Normally {money(normalTotal)}</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="listedUnder">Listed under teacher</Label>
              <select
                id="listedUnder"
                className="border-input bg-background focus-visible:ring-ring h-12 w-full rounded-md border px-3 py-1 text-base shadow-xs focus-visible:ring-2 focus-visible:outline-none"
                value={filed ?? ""}
                onChange={(e) => setListedUnder(e.target.value === "" ? null : Number(e.target.value))}
              >
                {teacherChoices.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {row && !dirty && <p className="text-muted-foreground text-sm">No fee or course is changed.</p>}
            <p className="text-muted-foreground text-xs">Used from the next payment taken. Payments already taken do not change.</p>

            <div className={FOOTER}>
              {state.error && !pending && (
                <p role="alert" className="text-destructive text-sm font-medium">
                  {state.error}
                </p>
              )}
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="h-12 flex-1" disabled={pending} onClick={() => go("form")}>
                  Back
                </Button>
                <Button type="button" className="h-12 flex-[2] text-base" disabled={pending || problem !== null} onClick={save}>
                  {pending ? "Saving…" : isCreate ? "Yes, create it" : "Yes, save it"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
