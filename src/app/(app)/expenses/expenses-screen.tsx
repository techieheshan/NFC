"use client";

import Link from "next/link";
import { useCallback, useState, useTransition } from "react";
import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { decimalToCents, formatCents, formatMoney } from "@/lib/cents";
import { friendlyDate } from "@/lib/friendly-date";

import type { ActionState, Authorizer, DateRange, ExpenseFilters, ExpenseRow, StaffAdvanceReport } from "./actions";
import {
  DeleteExpenseDialog,
  EditExpenseDialog,
  StaffAdvanceDialog,
  TeacherAdvanceDialog,
  XenonExpenseDialog,
  type Option,
} from "./expense-dialogs";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

type Props = {
  initialExpenses: ExpenseRow[];
  initialReport: StaffAdvanceReport;
  teachers: Option[];
  authorizers: Authorizer[];
  staff: Option[];
  /** ADMIN: everyone a staff advance can be given to. */
  advanceTo: { value: string; label: string }[];
  today: string;
  tab: "all" | "staff";
  /** ADMIN: edit, delete, and everything about staff advances. The server guards each of these itself. */
  isAdmin: boolean;
  filters: ExpenseFilters;
  range: DateRange;
  filterUi: React.ReactNode;
  listExpenses: (f: ExpenseFilters) => Promise<ExpenseRow[]>;
  listStaffAdvances: (r: DateRange) => Promise<StaffAdvanceReport>;
  createTeacherAdvance: Action;
  createXenonExpense: Action;
  updateExpense: Action;
  deleteExpense: Action;
};

export function ExpensesScreen({
  initialExpenses,
  initialReport,
  teachers,
  authorizers,
  staff,
  advanceTo,
  today,
  tab,
  isAdmin,
  filters,
  range,
  filterUi,
  listExpenses,
  listStaffAdvances,
  createTeacherAdvance,
  createXenonExpense,
  updateExpense,
  deleteExpense,
}: Props) {
  const [rows, setRows] = useState(initialExpenses);
  const [report, setReport] = useState(initialReport);
  const [, startTransition] = useTransition();

  const [adding, setAdding] = useState<"teacher" | "xenon" | "staff" | null>(null);
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const [deleting, setDeleting] = useState<ExpenseRow | null>(null);
  const close = useCallback((open: boolean) => {
    if (!open) setAdding(null);
  }, []);

  // Re-read through the guarded actions after a write, rather than waiting on
  // revalidation to reach a remote database.
  const refresh = useCallback(() => {
    startTransition(async () => {
      setRows(await listExpenses(filters));
      setReport(await listStaffAdvances(range));
    });
  }, [listExpenses, listStaffAdvances, filters, range]);

  const total = rows.reduce((s, r) => s + decimalToCents(r.amount), 0);

  const add = (kind: "teacher" | "xenon" | "staff", label: string) => (
    <Button variant="secondary" className="h-auto min-h-14 flex-col gap-0.5 px-1 py-2 text-xs whitespace-normal" onClick={() => setAdding(kind)}>
      <Plus className="size-4" aria-hidden />
      <span className="w-min text-center leading-tight">{label}</span>
    </Button>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-xl font-semibold">Expenses</h1>

      <div className={`grid gap-2 ${isAdmin ? "grid-cols-3" : "grid-cols-2"}`}>
        {add("teacher", "Teacher advance")}
        {add("xenon", "Xenon expense")}
        {isAdmin && add("staff", "Staff advance")}
      </div>

      {isAdmin && (
        <nav aria-label="Which list" className="bg-muted grid grid-cols-2 gap-1 rounded-xl p-1">
          {([["all", "All expenses"], ["staff", "Staff advances"]] as const).map(([key, label]) => (
            <Link
              key={key}
              href={`/expenses?tab=${key}`}
              aria-current={tab === key ? "page" : undefined}
              className={`flex min-h-11 items-center justify-center rounded-lg text-sm font-medium ${tab === key ? "bg-background shadow-sm" : "text-muted-foreground"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}

      {filterUi}

      {tab === "all" ? (
        rows.length === 0 ? (
          <Empty text="No expenses in this view." />
        ) : (
          <>
            <Total label={`${rows.length} ${rows.length === 1 ? "expense" : "expenses"}`} amount={formatCents(total)} />
            <ul className="divide-y rounded-xl border">
              {rows.map((r) => (
                <li key={r.id}>
                  <details className="group">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium group-open:whitespace-normal">{r.reason}</span>
                        <span className="text-muted-foreground block text-xs">
                          {friendlyDate(r.date)} · {r.person?.name ?? r.typeLabel}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold tabular-nums">{formatMoney(r.amount)}</span>
                        {r.isStaffAdvance && <Badge variant="outline">Staff advance</Badge>}
                      </span>
                      <ChevronDown className="text-muted-foreground size-4 shrink-0 group-open:[transform:rotate(180deg)]" aria-hidden />
                    </summary>
                    <div className="space-y-2 px-3 pb-3">
                      <p className="text-muted-foreground text-xs">
                        {r.typeLabel} · Authorized by {r.authorizedBy} · entered by {r.recordedBy}
                      </p>
                      {isAdmin && (
                        <div className="flex gap-2">
                          <Button variant="outline" className="min-h-11 gap-1.5" onClick={() => setEditing(r)}>
                            <Pencil className="size-4" aria-hidden />
                            Edit
                          </Button>
                          <Button variant="outline" className="min-h-11 gap-1.5" onClick={() => setDeleting(r)}>
                            <Trash2 className="size-4" aria-hidden />
                            Delete
                          </Button>
                        </div>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </>
        )
      ) : report.rows.length === 0 ? (
        <Empty text="No staff advances in this view." />
      ) : (
        <>
          <Total label="Total advanced" amount={formatMoney(report.grandTotal)} />
          <ul className="divide-y rounded-xl border text-sm">
            {report.totals.map((t) => (
              <li key={t.staffId} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{t.staff}</span>
                  <span className="text-muted-foreground block text-xs">
                    {t.count} {t.count === 1 ? "advance" : "advances"}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{formatMoney(t.total)}</span>
              </li>
            ))}
          </ul>
          <ul className="divide-y rounded-xl border text-sm">
            {report.rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  <span className="block break-words">{r.reason}</span>
                  <span className="text-muted-foreground block text-xs">
                    {friendlyDate(r.date)} · {r.staff} · Authorized by {r.authorizedBy}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{formatMoney(r.amount)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Each add form is mounted only while open, so it always starts empty. */}
      {adding === "teacher" && (
        <TeacherAdvanceDialog open onOpenChange={close} onDone={refresh} action={createTeacherAdvance} teachers={teachers} authorizers={authorizers} today={today} />
      )}
      {adding === "xenon" && <XenonExpenseDialog open onOpenChange={close} onDone={refresh} action={createXenonExpense} authorizers={authorizers} today={today} />}
      {isAdmin && adding === "staff" && (
        <StaffAdvanceDialog open onOpenChange={close} onDone={refresh} action={createXenonExpense} staff={advanceTo} authorizers={authorizers} today={today} />
      )}

      {isAdmin && (
        <>
          <EditExpenseDialog
            key={editing ? `edit-${editing.id}` : "edit-closed"}
            row={editing}
            onOpenChange={(o) => !o && setEditing(null)}
            onDone={refresh}
            action={updateExpense}
            teachers={teachers}
            staff={staff}
            authorizers={authorizers}
            today={today}
          />
          <DeleteExpenseDialog
            key={deleting ? `del-${deleting.id}` : "del-closed"}
            row={deleting}
            onOpenChange={(o) => !o && setDeleting(null)}
            onDone={refresh}
            action={deleteExpense}
          />
        </>
      )}
    </div>
  );
}

function Total({ label, amount }: { label: string; amount: string }) {
  return (
    <div className="bg-muted flex items-center justify-between rounded-xl px-3 py-3">
      <span className="text-sm">{label}</span>
      <span className="text-lg font-semibold tabular-nums">{amount}</span>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed p-6 text-center text-sm">{text}</p>;
}
