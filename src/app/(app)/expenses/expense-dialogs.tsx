"use client";

import { startTransition, useActionState, useEffect, useState } from "react";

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
import { Picker, type PickerOption } from "@/components/ui/picker";
import { formatMoney } from "@/lib/cents";
import { friendlyDate } from "@/lib/friendly-date";

import type { ActionState, Authorizer, ExpenseRow } from "./actions";

const EMPTY: ActionState = { ok: false };

export type Option = { id: number; name: string };

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Runs the action and closes the dialog once it has saved. */
function useExpenseAction(action: Action, onOpenChange: (open: boolean) => void, onDone: () => void) {
  const [state, formAction, pending] = useActionState(action, EMPTY);
  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      onDone();
    }
  }, [state.ok, onOpenChange, onDone]);

  // Not `action={formAction}`: React 19 wipes a form after its action, refused saves included, and that once cleared the
  // "staff advance" tick so the next save recorded an ordinary expense. Sent by hand, nothing is wiped.
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  };
  return { state, pending, onSubmit };
}

/** A labelled choice from the app's own list (never the phone's black dropdown). */
function Choose({
  name,
  label,
  placeholder,
  initial,
  options,
}: {
  name: string;
  label: string;
  placeholder: string;
  initial: string;
  options: PickerOption[];
}) {
  const [value, setValue] = useState(initial);
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Picker name={name} value={value} onChange={setValue} title={label} placeholder={placeholder} options={options} />
    </div>
  );
}

const people = (list: Option[]): PickerOption[] => list.map((p) => ({ value: String(p.id), label: p.name }));

function AmountAndReason({ amount, reason }: { amount?: string; reason?: string }) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="amount">Amount</Label>
        <Input id="amount" name="amount" type="number" inputMode="decimal" step="0.01" min="0.01" defaultValue={amount ?? ""} placeholder="0.00" required className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="reason">Reason</Label>
        <Input id="reason" name="reason" defaultValue={reason ?? ""} placeholder="What was it for?" autoComplete="off" required className="h-11" />
      </div>
    </>
  );
}

/**
 * Who gave permission for the spend.
 *
 * Required on every expense: the institute's rule is that money leaves only on
 * someone's say-so, and the books have to name them. It is a record, not a live
 * approval — the person at the keyboard states who authorised it, and the
 * server re-checks that the id is an active admin or staff account.
 */
function AuthorizedByField({ authorizers, initial }: { authorizers: Authorizer[]; initial: string }) {
  return (
    <Choose
      name="authorizedById"
      label="Authorized by"
      placeholder="Who approved this?"
      initial={initial}
      options={authorizers.map((a) => ({ value: a.id, label: a.name, hint: a.role === "ADMIN" ? "Admin" : "Staff" }))}
    />
  );
}

function FormShell({
  title,
  hint,
  error,
  pending,
  saveLabel,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  hint: string;
  error?: string;
  pending: boolean;
  saveLabel: string;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
      <form onSubmit={onSubmit} className="space-y-4">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{hint}</DialogDescription>
        </DialogHeader>
        {children}
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="min-h-11" disabled={pending}>
            {pending ? "Saving…" : saveLabel}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

type AddProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  action: Action;
  authorizers: Authorizer[];
  today: string;
};

export function TeacherAdvanceDialog({ open, onOpenChange, onDone, action, teachers, authorizers, today }: AddProps & { teachers: Option[] }) {
  const { state, pending, onSubmit } = useExpenseAction(action, onOpenChange, onDone);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormShell title="Teacher advance" hint="Taken off that teacher’s payslip for the month of this date." error={state.error} pending={pending} saveLabel="Record advance" onSubmit={onSubmit} onClose={() => onOpenChange(false)}>
        <Choose name="teacherId" label="Teacher" placeholder="Pick a teacher…" initial="" options={people(teachers)} />
        <DateBox name="date" label="Date" today={today} defaultValue={today} />
        <AmountAndReason />
        <AuthorizedByField authorizers={authorizers} initial="" />
      </FormShell>
    </Dialog>
  );
}

/** A Xenon expense. */
export function XenonExpenseDialog({ open, onOpenChange, onDone, action, authorizers, today }: AddProps) {
  const { state, pending, onSubmit } = useExpenseAction(action, onOpenChange, onDone);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormShell title="Xenon expense" hint="An institute cost." error={state.error} pending={pending} saveLabel="Record expense" onSubmit={onSubmit} onClose={() => onOpenChange(false)}>
        <DateBox name="date" label="Date" today={today} defaultValue={today} />
        <AmountAndReason />
        <AuthorizedByField authorizers={authorizers} initial="" />
      </FormShell>
    </Dialog>
  );
}

/** ADMIN only. A staff advance is a Xenon expense with a flag and a staff member; it has its own form, so it cannot be forgotten. */
export function StaffAdvanceDialog({ open, onOpenChange, onDone, action, staff, authorizers, today }: AddProps & { staff: Option[] }) {
  const { state, pending, onSubmit } = useExpenseAction(action, onOpenChange, onDone);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <FormShell title="Staff advance" hint="Money advanced to a staff member. Only admins can see it." error={state.error} pending={pending} saveLabel="Record advance" onSubmit={onSubmit} onClose={() => onOpenChange(false)}>
        <input type="hidden" name="isStaffAdvance" value="on" />
        <Choose name="staffId" label="Staff member" placeholder="Pick a staff member…" initial="" options={people(staff)} />
        <DateBox name="date" label="Date" today={today} defaultValue={today} />
        <AmountAndReason />
        <AuthorizedByField authorizers={authorizers} initial="" />
      </FormShell>
    </Dialog>
  );
}

/** ADMIN-only correction of a recorded expense. */
export function EditExpenseDialog({
  row,
  onOpenChange,
  onDone,
  action,
  teachers,
  staff,
  authorizers,
  today,
}: {
  row: ExpenseRow | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  action: Action;
  teachers: Option[];
  staff: Option[];
  authorizers: Authorizer[];
  today: string;
}) {
  const { state, pending, onSubmit } = useExpenseAction(action, onOpenChange, onDone);
  if (!row) return null;
  const personId = String(row.person?.id ?? "");

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <FormShell title="Edit expense" hint={row.isStaffAdvance ? "Staff advance" : row.typeLabel} error={state.error} pending={pending} saveLabel="Save" onSubmit={onSubmit} onClose={() => onOpenChange(false)}>
        <input type="hidden" name="id" value={row.id} />
        {row.typeCode === "TEACHER_ADVANCE" && <Choose name="teacherId" label="Teacher" placeholder="Pick a teacher…" initial={personId} options={people(teachers)} />}
        {row.isStaffAdvance && <Choose name="staffId" label="Staff member" placeholder="Pick a staff member…" initial={personId} options={people(staff)} />}
        <DateBox name="date" label="Date" today={today} defaultValue={row.date} />
        <AmountAndReason amount={row.amount} reason={row.reason} />
        <AuthorizedByField authorizers={authorizers} initial={row.authorizedById} />
      </FormShell>
    </Dialog>
  );
}

/** ADMIN-only delete of a mistaken entry. */
export function DeleteExpenseDialog({
  row,
  onOpenChange,
  onDone,
  action,
}: {
  row: ExpenseRow | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
  action: Action;
}) {
  const { state, pending, onSubmit } = useExpenseAction(action, onOpenChange, onDone);
  if (!row) return null;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Delete this expense?</DialogTitle>
            <DialogDescription>
              {friendlyDate(row.date)} · {row.reason} · {formatMoney(row.amount)}
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="id" value={row.id} />
          <p className="text-sm">It is removed for good and cannot be brought back.</p>
          {state.error && (
            <p role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
              Keep it
            </Button>
            <Button type="submit" variant="destructive" className="min-h-11" disabled={pending}>
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
