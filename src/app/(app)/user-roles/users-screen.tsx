"use client";

import { useActionState, useEffect, useState } from "react";
import { ChevronRight, KeyRound, Nfc, Lock, LogOut, Power, UserPlus, GraduationCap, ShieldCheck, Users } from "lucide-react";

import { SelectBox } from "@/components/form-boxes";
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

import { CardField } from "./card-field";
import { enrollNfcCard, unlockAccount } from "./staff-card-actions";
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
  // One colour per group, always with its icon and word, so the colour is never the only sign.
  { role: "ADMIN", id: "admins", title: "Admins", Icon: ShieldCheck, edge: "border-[#c4a1f0]", head: "bg-[#f1e7fd] text-[#5b21a6]" },
  { role: "STAFF", id: "staff", title: "Staff", Icon: Users, edge: "border-[#8ecae6]", head: "bg-[#e0f2fe] text-[#075985]" },
  { role: "TEACHER", id: "teachers", title: "Teachers", Icon: GraduationCap, edge: "border-[#8fd3a8]", head: "bg-[#def7e6] text-[#166534]" },
] as const;

export function UsersScreen({ users }: { users: UserRow[] }) {
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const [toggling, setToggling] = useState<UserRow | null>(null);
  const [signingOut, setSigningOut] = useState<UserRow | null>(null);
  const [managing, setManaging] = useState<UserRow | null>(null);
  const [carding, setCarding] = useState<UserRow | null>(null);

  const activeAdmins = users.filter((u) => u.role === "ADMIN" && u.active).length;
  const lockedUsers = users.filter((u) => u.active && u.lockedUntil && !u.isSelf);
  // Close the person sheet first, then open the existing dialog: never a dialog on top of a dialog.
  const pick = (open: (u: UserRow) => void) => (u: UserRow) => {
    setManaging(null);
    open(u);
  };

  return (
    <div id="logins" className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">User Roles</h1>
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
          <section key={g.role} id={g.id} aria-label={g.title} className="scroll-mt-20">
            <div className={`divide-y overflow-hidden rounded-xl border-2 ${g.edge}`}>
              <h2 className={`flex items-center gap-2 px-3 py-2.5 text-sm font-semibold ${g.head}`}>
                <g.Icon className="size-4 shrink-0" aria-hidden />
                {g.title}
                <span className="ml-auto font-medium">{on.length}</span>
              </h2>
              <ul className="divide-y">
                {on.map((u) => (
                  <PersonRow key={u.id} u={u} onOpen={setManaging} />
                ))}
              </ul>
              {off.length > 0 && (
                <details>
                  <summary className="text-muted-foreground flex min-h-11 cursor-pointer items-center px-3 text-xs font-medium">
                    Turned off ({off.length})
                  </summary>
                  <ul className="divide-y border-t">
                    {off.map((u) => (
                      <PersonRow key={u.id} u={u} onOpen={setManaging} />
                    ))}
                  </ul>
                </details>
              )}
            </div>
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
          onCard={pick(setCarding)}
        />
      )}

      {creating && <CreateDialog onClose={() => setCreating(false)} />}
      {resetting && (
        <ResetDialog key={resetting.id} user={resetting} onClose={() => setResetting(null)} />
      )}
      {carding && <AddCardDialog key={carding.id} user={carding} onClose={() => setCarding(null)} />}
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

/** What a login is linked to, when that says more than its username does. */
const linkedName = (u: UserRow) => (u.linkedTo && u.linkedTo.toLowerCase() !== u.username.toLowerCase() ? u.linkedTo : null);

/** One person: a single tappable row. Everything you can do to them is one tap away, in plain words, in the sheet. */
function PersonRow({ u, onOpen }: { u: UserRow; onOpen: (u: UserRow) => void }) {
  const status = !u.active ? "Turned off" : u.lockedUntil ? "Locked" : u.mustChangePassword ? "Must pick a new password" : null;
  const linked = linkedName(u);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(u)}
        className="focus-visible:ring-ring flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:outline-none"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
            <span className="break-all">{u.username}</span>
            {u.isSelf && <Badge variant="outline">You</Badge>}
          </span>
          {linked && <span className="text-muted-foreground block truncate text-xs">{linked}</span>}
        </span>
        {status && (
          <span className={`shrink-0 text-xs font-medium ${u.lockedUntil && u.active ? "text-[#92400e]" : "text-muted-foreground"}`}>{status}</span>
        )}
        <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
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
  onCard,
}: {
  u: UserRow;
  activeAdmins: number;
  onClose: () => void;
  onReset: (u: UserRow) => void;
  onSignOut: (u: UserRow) => void;
  onToggle: (u: UserRow) => void;
  onCard: (u: UserRow) => void;
}) {
  const cannotOff = u.active && (u.isSelf || (u.role === "ADMIN" && activeAdmins === 1));
  const why = u.isSelf ? "You cannot turn off your own login." : "This is the last active admin, so it must stay on.";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="break-all">{u.username}</DialogTitle>
          <DialogDescription>
            {u.role === "ADMIN" ? "Admin" : u.role === "STAFF" ? "Staff" : "Teacher"}
            {linkedName(u) ? ` · ${linkedName(u)}` : ""}
            {!u.active ? " · Turned off" : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {u.active && u.lockedUntil && !u.isSelf && <LockedBar u={u} />}
          <SheetAction icon={KeyRound} title="Set a new password" help="Choose one for them. They must change it when they next sign in." onClick={() => onReset(u)} />
          {u.active && u.role === "STAFF" && (
            <SheetAction icon={Nfc} title="Add a card" help="Tap their card on this phone, or type its number." onClick={() => onCard(u)} />
          )}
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
  const [role, setRole] = useState(state.values?.role ?? "STAFF");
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
              <SelectBox
                name="role" label="Role" value={role} onChange={setRole}
                options={[{ value: "STAFF", label: "Staff" }, { value: "ADMIN", label: "Admin" }]}
              />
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
            {role === "STAFF" && <CardField start={v?.uid ?? ""} />}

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

/** Give an existing staff login a card from the person sheet. The same action as the Card sign-in list below, with no label. */
function AddCardDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const [state, action, pending] = useActionState(enrollNfcCard, EMPTY);
  useCloseOnSuccess(state.ok, onClose);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form action={action} className="space-y-4">
          <input type="hidden" name="userId" value={user.id} />
          <DialogHeader>
            <DialogTitle className="break-all">Add a card for {user.username}</DialogTitle>
            <DialogDescription>A student&apos;s card is refused. A card that was removed before cannot be added again.</DialogDescription>
          </DialogHeader>
          <CardField start={state.values?.uid ?? ""} required title="Card" />
          {state.error && <p role="alert" className="text-destructive text-sm">{state.error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save card"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
