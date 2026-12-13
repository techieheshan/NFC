"use client";

import {
  startTransition,
  useCallback,
  useState,
} from "react";
import {
  AlertTriangle,
  Layers,
  Pencil,
  Plus,
  Power,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { comboClashes, feeCents, money } from "@/lib/combo-form";

import type {
  ActionState,
  ComboRow,
  CourseOption,
  TeacherOption,
} from "./actions";
import { ComboDialog } from "./combo-dialog";
import { WARN } from "./warning";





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
          <p className="hidden sm:block text-muted-foreground mt-1 text-sm">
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
