"use client";

import { useActionState, useEffect, useState } from "react";
import { KeyRound, Pencil, Phone, Plus } from "lucide-react";

import { friendlyDate } from "@/lib/friendly-date";
import { colomboNow } from "@/lib/colombo-time";
import { DateBox } from "@/components/form-boxes";
import { Badge } from "@/components/ui/badge";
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

import type { ActionState } from "./actions";

export type TeacherRow = {
  id: number;
  name: string;
  nic: string | null;
  phone: string | null;
  /** "YYYY-MM-DD" or null — pre-formatted server-side for the date input. */
  joinDate: string | null;
  active: boolean;
  username: string | null;
  /** The linked login's id, so its password can be reset from this row. */
  userId: string | null;
};

const EMPTY: ActionState = { ok: false };

type Props = {
  rows: TeacherRow[];
  createAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  updateAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  toggleAction: (formData: FormData) => Promise<void>;
  resetPasswordAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
};

export function TeacherManager({
  rows,
  createAction,
  updateAction,
  toggleAction,
  resetPasswordAction,
}: Props) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<TeacherRow | null>(null);
  const [resetting, setResetting] = useState<TeacherRow | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Teachers</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {rows.filter((r) => r.active).length} active of {rows.length}
          </p>
        </div>
        <Button onClick={() => setCreating(true)} className="h-11 shrink-0 gap-2">
          <Plus className="size-4" aria-hidden />
          Add teacher
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="font-medium">No teachers yet</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Add a teacher and their login to start creating courses.
          </p>
          <Button onClick={() => setCreating(true)} className="mt-4 gap-2">
            <Plus className="size-4" aria-hidden />
            Add teacher
          </Button>
        </div>
      ) : (
        <>
          <ul className="space-y-2">
            {rows.filter((r) => r.active).map((row) => (
              <TeacherCard key={row.id} row={row} toggleAction={toggleAction} onEdit={setEditing} onReset={setResetting} />
            ))}
          </ul>
          {rows.some((r) => !r.active) && (
            <details className="rounded-2xl border">
              <summary className="text-muted-foreground flex min-h-12 cursor-pointer items-center px-3 text-sm font-medium">
                Turned off ({rows.filter((r) => !r.active).length})
              </summary>
              <ul className="space-y-2 p-3 pt-0">
                {rows.filter((r) => !r.active).map((row) => (
                  <TeacherCard key={row.id} row={row} toggleAction={toggleAction} onEdit={setEditing} onReset={setResetting} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      <TeacherDialog
        key={creating ? "create" : "create-closed"}
        open={creating}
        onOpenChange={setCreating}
        action={createAction}
        mode="create"
      />

      <TeacherDialog
        key={editing ? `edit-${editing.id}` : "edit-closed"}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        action={updateAction}
        mode="edit"
        row={editing}
      />
      {resetting && (
        <ResetPasswordDialog
          key={resetting.id}
          row={resetting}
          action={resetPasswordAction}
          onClose={() => setResetting(null)}
        />
      )}
      </div>
  );
}

/**
 * One teacher: name and status, the phone as a tap-to-call link, the login name (or "No login"), then Edit and Password side by side and
 * Deactivate full width. Same three actions as the old table row, every button 44 px.
 */
function TeacherCard({
  row,
  toggleAction,
  onEdit,
  onReset,
}: {
  row: TeacherRow;
  toggleAction: (formData: FormData) => Promise<void>;
  onEdit: (row: TeacherRow) => void;
  onReset: (row: TeacherRow) => void;
}) {
  return (
    <li className={`rounded-2xl border bg-white p-3 ${row.active ? "" : "opacity-70"}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-base font-semibold">
            <span className="break-words">{row.name}</span>
            {!row.active && <Badge variant="secondary">Off</Badge>}
          </p>
          <p className="text-muted-foreground text-sm">{row.phone ?? "No phone"}</p>
        </div>
        {row.phone && (
          <a
            href={`tel:${row.phone}`}
            aria-label={`Call ${row.name}`}
            className="focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-full bg-[#f1e8fb] text-[#6b2fb3] focus-visible:ring-2 focus-visible:outline-none"
          >
            <Phone className="size-5" aria-hidden />
          </a>
        )}
      </div>
      <p className="text-muted-foreground mt-1 text-sm">
        Login: {row.username ? <span className="font-mono text-xs">{row.username}</span> : "none"}
        {row.nic ? ` · NIC ${row.nic}` : ""}
        {row.joinDate ? ` · joined ${friendlyDate(row.joinDate)}` : ""}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Button variant="outline" className="h-11 gap-1 px-1 text-sm" onClick={() => onEdit(row)}>
          <Pencil className="size-4 shrink-0" aria-hidden />
          Edit
        </Button>
        {row.userId ? (
          <Button variant="outline" className="h-11 gap-1 px-1 text-sm" onClick={() => onReset(row)}>
            <KeyRound className="size-4 shrink-0" aria-hidden />
            Password
          </Button>
        ) : (
          <span />
        )}
        <form action={toggleAction} className="flex">
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="active" value={row.active ? "false" : "true"} />
          <Button variant="outline" type="submit" className="h-11 flex-1 px-1 text-sm">
            {row.active ? "Deactivate" : "Reactivate"}
          </Button>
        </form>
      </div>
    </li>
  );
}

function TeacherDialog({
  open,
  onOpenChange,
  action,
  mode,
  row,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  mode: "create" | "edit";
  row?: TeacherRow | null;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);

  useEffect(() => {
    if (state.ok) onOpenChange(false);
  }, [state.ok, onOpenChange]);

  const isCreate = mode === "create";
  // An existing teacher without a login can't have one renamed here — creating
  // one needs a password, which belongs to the User/Roles tag.
  const showUsername = isCreate || Boolean(row?.username);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>{isCreate ? "Add teacher" : "Edit teacher"}</DialogTitle>
            <DialogDescription>
              {isCreate
                ? "Creates the teacher and their login together."
                : "Update details. Password changes live in User Roles."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {row && <input type="hidden" name="id" value={row.id} />}

            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                name="name"
                defaultValue={row?.name ?? ""}
                autoComplete="off"
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="nic">NIC</Label>
                <Input
                  id="nic"
                  name="nic"
                  defaultValue={row?.nic ?? ""}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input
                  id="phone"
                  name="phone"
                  defaultValue={row?.phone ?? ""}
                  autoComplete="off"
                />
              </div>
            </div>

            <div className="space-y-2">
              <DateBox name="joinDate" label="Join date" defaultValue={row?.joinDate ?? ""} today={colomboNow().date} optional />
            </div>

            {showUsername && (
              <div className="space-y-4 rounded-lg border p-4">
                <p className="text-sm font-medium">Login</p>

                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    name="username"
                    defaultValue={row?.username ?? ""}
                    autoComplete="off"
                    autoCapitalize="none"
                    required={isCreate}
                  />
                </div>

                {isCreate && (
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      required
                    />
                    <p className="text-muted-foreground text-xs">
                      At least 8 characters. The teacher signs in with this.
                    </p>
                  </div>
                )}
              </div>
            )}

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
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : isCreate ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Staff-reachable password reset for a teacher login.
 *
 * The current password is not asked for — the point is that the teacher has
 * forgotten it. Everything else follows Auth Hardening: they must set their own
 * on next login, and every session they hold is ended.
 */
function ResetPasswordDialog({
  row,
  action,
  onClose,
}: {
  row: TeacherRow;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState(action, EMPTY);

  useEffect(() => {
    if (state.ok) onClose();
  }, [state.ok, onClose]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>Reset {row.name}&apos;s password</DialogTitle>
            <DialogDescription>
              Login <span className="font-mono">{row.username}</span>. The old
              password isn&apos;t needed. Tell them the new one directly — they
              will be asked to choose their own the next time they sign in, and
              any device still signed in as them is signed out.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <input type="hidden" name="userId" value={row.userId ?? ""} />
            <div className="space-y-2">
              <Label htmlFor="teacher-password">New password</Label>
              <Input
                id="teacher-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
              />
              <p className="text-muted-foreground text-xs">At least 8 characters.</p>
            </div>
            {state.error && (
              <p role="alert" className="text-destructive text-sm">
                {state.error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Set password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
