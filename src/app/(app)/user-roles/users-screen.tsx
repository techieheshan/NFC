"use client";

import { useActionState, useEffect, useState } from "react";
import { ChevronRight, KeyRound, Lock, LogOut, Power, UserPlus } from "lucide-react";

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

import { unlockAccount } from "./staff-card-actions";
import {
  createUser,
  logOutAllSessions,
  resetPassword,
  setUserActive,
  type ActionState,
  type UserRow,
} from "./actions";

const EMPTY: ActionState = { ok: false };

/** The order people are thought about: admins first, then staff, then teachers. */
const GROUPS = [
  { role: "ADMIN", id: "admins", title: "Admins", blurb: "Run the institute. Only admins can open this page." },
  { role: "STAFF", id: "staff", title: "Staff", blurb: "Counter and office logins. They can sign in with an NFC card." },
  { role: "TEACHER", id: "teachers", title: "Teachers", blurb: "Made together with the teacher under Setup → Teachers. Reset or turn off here." },
] as const;

const SELECT_CLASS =
  "border-input bg-background h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs";

export function UsersScreen({ users }: { users: UserRow[] }) {
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const [toggling, setToggling] = useState<UserRow | null>(null);
  const [signingOut, setSigningOut] = useState<UserRow | null>(null);
  const [managing, setManaging] = useState<UserRow | null>(null);

  const activeAdmins = users.filter((u) => u.role === "ADMIN" && u.active).length;
  const lockedUsers = users.filter((u) => u.active && u.lockedUntil && !u.isSelf);
  // Close the person sheet first, then open the existing dialog: never a dialog on top of a dialog.
  const pick = (open: (u: UserRow) => void) => (u: UserRow) => {
    setManaging(null);
    open(u);
  };

  return (
    <div id="logins" className="scroll-mt-20 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">User Roles</h1>
          <p className="hidden sm:block text-muted-foreground mt-1 text-sm">
            Who can sign in, grouped by role.
          </p>
        </div>
        <Button className="h-11 gap-1.5" onClick={() => setCreating(true)}>
          <UserPlus className="size-4" aria-hidden />
          New user
        </Button>
      </div>

      {lockedUsers.length > 0 && (
        <section aria-label="Locked logins" className="space-y-2">
          {lockedUsers.map((u) => (
            <LockedBar key={u.id} u={u} />
          ))}
        </section>
      )}

      {GROUPS.map((g) => {
        const mine = users.filter((u) => u.role === g.role);
        if (mine.length === 0) return null;
        const on = mine.filter((u) => u.active);
        const off = mine.filter((u) => !u.active);
        return (
          <section key={g.role} id={g.id} aria-label={g.title} className="scroll-mt-20 space-y-2">
            <h2 className="flex items-baseline gap-2 text-lg font-semibold">
              {g.title}
              <span className="text-muted-foreground text-sm font-normal">{on.length} on{off.length > 0 ? ` · ${off.length} off` : ""}</span>
            </h2>
            <p className="text-muted-foreground text-sm">{g.blurb}</p>
            <ul className="space-y-2">
              {on.map((u) => (
                <PersonRow key={u.id} u={u} onOpen={setManaging} />
              ))}
            </ul>
            {off.length > 0 && (
              <details className="rounded-2xl border">
                <summary className="text-muted-foreground flex min-h-12 cursor-pointer items-center px-3 text-sm font-medium">
                  Turned off ({off.length})
                </summary>
                <ul className="space-y-2 p-3 pt-0">
                  {off.map((u) => (
                    <PersonRow key={u.id} u={u} onOpen={setManaging} />
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}

      {managing && (
        <ManageSheet
          key={managing.id}
          u={managing}
          activeAdmins={activeAdmins}
          onClose={() => setManaging(null)}
          onReset={pick(setResetting)}
          onSignOut={pick(setSigningOut)}
          onToggle={pick(setToggling)}
        />
      )}

      {creating && <CreateDialog onClose={() => setCreating(false)} />}
      {resetting && (
        <ResetDialog key={resetting.id} user={resetting} onClose={() => setResetting(null)} />
      )}
      {toggling && (
        <ToggleDialog key={toggling.id} user={toggling} onClose={() => setToggling(null)} />
      )}
      {signingOut && (
        <SignOutDialog
          key={signingOut.id}
          user={signingOut}
          onClose={() => setSigningOut(null)}
        />
      )}
    </div>
  );
}

/** Closes itself once the action reports success. */
function useCloseOnSuccess(ok: boolean, onClose: () => void) {
  useEffect(() => {
    if (ok) onClose();
  }, [ok, onClose]);
}

/** One person: a single tappable row. Everything you can do to them is one tap away, in plain words, in the sheet. */
function PersonRow({ u, onOpen }: { u: UserRow; onOpen: (u: UserRow) => void }) {
  const status = !u.active ? "Turned off" : u.lockedUntil ? "Locked" : u.mustChangePassword ? "Must pick a new password" : null;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(u)}
        className="focus-visible:ring-ring flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left focus-visible:ring-2 focus-visible:outline-none"
      >
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-[#f1e8fb] text-base font-semibold text-[#6b2fb3] uppercase">
          {u.username.charAt(0)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 text-base font-semibold">
            <span className="break-all">{u.username}</span>
            {u.isSelf && <Badge variant="outline">You</Badge>}
          </span>
          <span className="text-muted-foreground block truncate text-sm">{u.linkedTo ?? "Not linked to a teacher or staff record"}</span>
          {status && (
            <span
              className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${u.lockedUntil && u.active ? "bg-[#fff1e0] text-[#92400e]" : "bg-[#f4f4f6] text-[#6b6b76]"}`}
            >
              {status}
            </span>
          )}
        </span>
        <ChevronRight className="text-muted-foreground size-5 shrink-0" aria-hidden />
      </button>
    </li>
  );
}

/**
 * The person sheet: three actions in plain words, each with a line saying what it does. These call the SAME handlers as before (they open the
 * existing dialogs); the disabled rules are the same too and now say why.
 */
function ManageSheet({
  u,
  activeAdmins,
  onClose,
  onReset,
  onSignOut,
  onToggle,
}: {
  u: UserRow;
  activeAdmins: number;
  onClose: () => void;
  onReset: (u: UserRow) => void;
  onSignOut: (u: UserRow) => void;
  onToggle: (u: UserRow) => void;
}) {
  const cannotOff = u.active && (u.isSelf || (u.role === "ADMIN" && activeAdmins === 1));
  const why = u.isSelf ? "You cannot turn off your own login." : "This is the last active admin, so it must stay on.";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="break-all">{u.username}</DialogTitle>
          <DialogDescription>
            {u.role === "ADMIN" ? "Admin" : u.role === "STAFF" ? "Staff" : "Teacher"} · {u.linkedTo ?? "Not linked to a teacher or staff record"}
            {!u.active ? " · Turned off" : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {u.active && u.lockedUntil && !u.isSelf && <LockedBar u={u} />}
          <SheetAction icon={KeyRound} title="Set a new password" help="Choose one for them. They must change it when they next sign in." onClick={() => onReset(u)} />
          <SheetAction icon={LogOut} title="Sign out of all devices" help="They are signed out everywhere and must log in again." onClick={() => onSignOut(u)} />
          <SheetAction
            icon={Power}
            title={u.active ? "Turn this login off" : "Turn this login on"}
            help={u.active ? "They can no longer sign in. Nothing is deleted." : "They can sign in again."}
            danger={u.active}
            disabled={cannotOff}
            note={cannotOff ? why : undefined}
            onClick={() => onToggle(u)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SheetAction({
  icon: Icon,
  title,
  help,
  onClick,
  danger = false,
  disabled = false,
  note,
}: {
  icon: typeof KeyRound;
  title: string;
  help: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  note?: string;
}) {
  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={`focus-visible:ring-ring flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 ${danger ? "border-[#f3c9c9] bg-[#fff6f6]" : "bg-white"}`}
      >
        <Icon className={`size-5 shrink-0 ${danger ? "text-[#b42318]" : "text-[#6b2fb3]"}`} aria-hidden />
        <span className="min-w-0">
          <span className={`block text-base font-semibold ${danger ? "text-[#b42318]" : ""}`}>{title}</span>
          <span className="text-muted-foreground block text-sm">{help}</span>
        </span>
      </button>
      {note && <p className="text-muted-foreground mt-1 px-1 text-sm">{note}</p>}
    </div>
  );
}

/** A locked login: an orange bar with an icon and words, and the one button that ends the lock now (ADMIN only, never your own — the action checks both). */
function LockedBar({ u }: { u: UserRow }) {
  const [state, action, pending] = useActionState(unlockAccount, EMPTY);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E8851C] bg-[#FFE9CF] p-2.5">
      <input type="hidden" name="userId" value={u.id} />
      <Lock className="size-5 shrink-0 text-[#6B3200]" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold text-[#6B3200]">
        {u.username} is locked until {u.lockedUntil}
      </p>
      <Button type="submit" className="min-h-11" disabled={pending}>
        {pending ? "Unlocking…" : "Unlock now"}
      </Button>
      {state.error && (
        <p role="alert" className="text-destructive w-full text-sm">
          {state.error}
        </p>
      )}
    </form>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const [state, formAction, pending] = useActionState(createUser, EMPTY);
  useCloseOnSuccess(state.ok, onClose);
  // React 19 resets the form once the action resolves; without these the
  // username would vanish on "already taken". Passwords are deliberately NOT
  // echoed — see `echo` in actions.ts.
  const v = state.values;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>New user</DialogTitle>
            <DialogDescription>
              An admin or staff login. Teacher logins belong to Setup → Teachers,
              where the teacher and the login are created together.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                name="username"
                defaultValue={v?.username ?? ""}
                autoComplete="off"
                spellCheck={false}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Role</Label>
              {/* Keyed on the echoed value: a <select> only applies
                  defaultValue at mount, and a reset to the disabled
                  placeholder would drop the field from the submission. */}
              <select
                id="role"
                name="role"
                key={v?.role ?? "STAFF"}
                className={SELECT_CLASS}
                defaultValue={v?.role ?? "STAFF"}
                required
              >
                <option value="STAFF">Staff</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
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
              {pending ? "Creating…" : "Create user"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResetDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const [state, formAction, pending] = useActionState(resetPassword, EMPTY);
  useCloseOnSuccess(state.ok, onClose);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>Reset {user.username}&apos;s password</DialogTitle>
            <DialogDescription>
              The current password is not needed. Tell them the new one directly —
              it is stored hashed and can never be read back.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <input type="hidden" name="id" value={user.id} />
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
              />
              <p className="text-muted-foreground text-xs">At least 8 characters.</p>
            </div>

            {user.isSelf && (
              <p className="bg-secondary text-secondary-foreground rounded-lg px-3 py-2 text-sm">
                This is your own login. You will stay signed in, but the new
                password is what you use next time.
              </p>
            )}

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

function ToggleDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const [state, formAction, pending] = useActionState(setUserActive, EMPTY);
  useCloseOnSuccess(state.ok, onClose);
  const deactivating = user.active;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>
              {deactivating ? "Deactivate" : "Reactivate"} {user.username}?
            </DialogTitle>
            <DialogDescription>
              {deactivating
                ? "They will be refused at login. Nothing is deleted — everything they recorded keeps their name on it."
                : "They will be able to sign in again with their existing password."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <input type="hidden" name="id" value={user.id} />
            <input type="hidden" name="active" value={deactivating ? "false" : "true"} />
            {state.error && (
              <p role="alert" className="text-destructive text-sm">
                {state.error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Keep as is
            </Button>
            <Button
              type="submit"
              variant={deactivating ? "destructive" : "default"}
              disabled={pending}
            >
              {pending ? "Saving…" : deactivating ? "Deactivate" : "Reactivate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SignOutDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const [state, formAction, pending] = useActionState(logOutAllSessions, EMPTY);
  useCloseOnSuccess(state.ok, onClose);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form action={formAction}>
          <DialogHeader>
            <DialogTitle>Sign {user.username} out everywhere?</DialogTitle>
            <DialogDescription>
              Every device they are signed in on is ended at its next request.
              Their password is unchanged — they can sign back in with it.
              {user.isSelf && " That includes this browser."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <input type="hidden" name="id" value={user.id} />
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
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Signing out…" : "Sign out everywhere"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
