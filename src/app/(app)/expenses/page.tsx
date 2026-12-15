import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { DateBox, SelectBox } from "@/components/form-boxes";
import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";
import { parseRealDate } from "@/lib/daily-summary-dates";
import { db } from "@/lib/db";
import { friendlyDate } from "@/lib/friendly-date";
import { seesStaffAdvances } from "@/lib/staff-advance";

import {
  createTeacherAdvance,
  createXenonExpense,
  deleteExpense,
  listAuthorizers,
  listExpenses,
  listStaffAdvances,
  updateExpense,
  type DateRange,
  type ExpenseFilters,
} from "./actions";
import { ExpensesScreen } from "./expenses-screen";

export const metadata = { title: "Expenses" };

function toStr(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw !== "" ? raw : undefined;
}

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  // Viewing is ADMIN + STAFF; the nav config is the single source for that.
  const user = await requireNavAccess("/expenses");
  const isAdmin = seesStaffAdvances(user.role);

  const params = await searchParams;
  const today = colomboNow().date;
  const tab = isAdmin && toStr(params.tab) === "staff" ? "staff" : "all";

  // This month unless dates are asked for, or "All dates". Junk in the URL is ignored (rule 23).
  const [fromKey, toKey] = tab === "staff" ? (["rfrom", "rto"] as const) : (["from", "to"] as const);
  const everything = toStr(params.all) === "1";
  const askedFrom = parseRealDate(toStr(params[fromKey])) ?? undefined;
  const askedTo = parseRealDate(toStr(params[toKey])) ?? undefined;
  const thisMonth = !everything && !askedFrom && !askedTo;
  const from = thisMonth ? `${today.slice(0, 8)}01` : askedFrom;
  const to = thisMonth ? today : askedTo;

  const typeParam = toStr(params.type);
  const type = typeParam === "TEACHER_ADVANCE" || typeParam === "XENON" ? typeParam : undefined;

  const [teachers, staff, authorizers] = await Promise.all([
    db.teacher.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    isAdmin ? db.staff.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    listAuthorizers(),
  ]);
  // Who a staff advance can go to: the staff records, plus STAFF logins from User Roles that have none yet.
  const logins = isAdmin
    ? await db.user.findMany({ where: { active: true, role: "STAFF", staffId: null }, select: { id: true, username: true }, orderBy: { username: "asc" } })
    : [];
  const advanceTo = [
    ...staff.map((s) => ({ value: String(s.id), label: s.name })),
    ...logins.map((l) => ({ value: `u:${l.id}`, label: l.username })),
  ];

  const askedPerson = toStr(params.person);
  const personOptions = [
    { value: "", label: "Anyone" },
    ...teachers.map((t) => ({ value: `t${t.id}`, label: t.name })),
    ...staff.map((s) => ({ value: `s${s.id}`, label: `${s.name} (staff)` })),
  ];
  const person = personOptions.some((o) => o.value === askedPerson) ? askedPerson : undefined;

  const filters: ExpenseFilters = { type, from, to, person };
  const range: DateRange = { from, to };
  const [expenses, report] = await Promise.all([listExpenses(filters), listStaffAdvances(range)]);

  const dates = !from && !to ? "All dates" : `${from ? friendlyDate(from) : "Start"} – ${to ? friendlyDate(to) : "today"}`;
  const chosen =
    tab === "staff"
      ? null
      : [
          type === "TEACHER_ADVANCE" ? "Teacher advances" : type === "XENON" ? "Xenon expenses" : "All types",
          personOptions.find((o) => o.value === (person ?? ""))!.label,
        ].join(" · ");

  /* A plain GET form, folded to one line that says what is being shown. */
  const filterUi = (
    <details className="rounded-xl border">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{dates}</span>
          {chosen && <span className="text-muted-foreground block text-xs">{chosen}</span>}
        </span>
        <span className="text-primary font-medium">Change</span>
        <ChevronDown className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </summary>
      <form method="get" className="flex flex-wrap items-end gap-3 border-t p-3">
        <input type="hidden" name="tab" value={tab} />
        <div className="w-full sm:w-auto sm:min-w-44 sm:flex-1">
          <DateBox name={fromKey} label="From" defaultValue={from ?? ""} today={today} optional />
        </div>
        <div className="w-full sm:w-auto sm:min-w-44 sm:flex-1">
          <DateBox name={toKey} label="To" defaultValue={to ?? ""} today={today} optional />
        </div>
        {tab === "all" && (
          <>
            <div className="w-full sm:w-auto sm:min-w-44 sm:flex-1">
              <SelectBox
                name="type" label="Type" defaultValue={type ?? ""}
                options={[{ value: "", label: "All types" }, { value: "TEACHER_ADVANCE", label: "Teacher advances" }, { value: "XENON", label: "Xenon expenses" }]}
              />
            </div>
            <div className="w-full sm:w-auto sm:min-w-44 sm:flex-1">
              <SelectBox name="person" label="Person" icon="teacher" defaultValue={person ?? ""} options={personOptions} />
            </div>
          </>
        )}
        <Button type="submit" className="min-h-11">Show</Button>
        {(from || to) && (
          <Button asChild variant="ghost" className="min-h-11">
            <Link href={`/expenses?tab=${tab}&all=1`}>All dates</Link>
          </Button>
        )}
        {!thisMonth && (
          <Button asChild variant="ghost" className="min-h-11">
            <Link href={`/expenses?tab=${tab}`}>This month</Link>
          </Button>
        )}
      </form>
    </details>
  );

  return (
    <ExpensesScreen
      // A filter change is a fresh server render; keying on it remounts the screen instead of syncing props into state (rule 17).
      key={`${tab}|${from ?? ""}|${to ?? ""}|${type ?? ""}|${person ?? ""}`}
      initialExpenses={expenses}
      initialReport={report}
      teachers={teachers}
      authorizers={authorizers}
      staff={staff}
      advanceTo={advanceTo}
      today={today}
      tab={tab}
      isAdmin={isAdmin}
      filters={filters}
      range={range}
      filterUi={filterUi}
      listExpenses={listExpenses}
      listStaffAdvances={listStaffAdvances}
      createTeacherAdvance={createTeacherAdvance}
      createXenonExpense={createXenonExpense}
      updateExpense={updateExpense}
      deleteExpense={deleteExpense}
    />
  );
}
