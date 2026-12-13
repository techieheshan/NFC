import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { DateBox, SelectBox } from "@/components/form-boxes";
import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { formatCents } from "@/lib/cents";
import { colomboNow } from "@/lib/colombo-time";
import { parseRealDate } from "@/lib/daily-summary-dates";
import { friendlyDate } from "@/lib/friendly-date";
import { splitIncomeTotals } from "@/lib/other-income";
import { columnToCents } from "@/lib/saved-day/money";

import { listActiveCategories, listIncomes, listReceivers } from "./actions";
import { IncomeScreen } from "./income-screen";

export const metadata = { title: "Other incomes" };


const toStr = (v: string | string[] | undefined) => {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw !== "" ? raw : undefined;
};

export default async function OtherIncomesPage({ searchParams }: PageProps<"/other-incomes">) {
  // Viewing and adding are ADMIN + STAFF; the nav config is the one source for that (rule 7).
  const user = await requireNavAccess("/other-incomes");
  const params = await searchParams;
  const today = colomboNow().date;

  // Junk in the URL is ignored, never an empty page or a crash (rule 23): one validated value drives the query AND the form.
  const from = parseRealDate(toStr(params.from)) ?? `${today.slice(0, 8)}01`;
  const to = parseRealDate(toStr(params.to)) ?? today;
  const category = toStr(params.category);

  const [rows, categories, receivers] = await Promise.all([
    listIncomes({ from, to, category }),
    listActiveCategories(),
    listReceivers(),
  ]);
  const t = splitIncomeTotals(rows.map((r) => ({ cents: columnToCents(r.amount), method: r.method, cancelled: r.cancelled })));

  // Folded to one line that says what is being shown; the three boxes are one tap away.
  const chosen = categories.find((c) => String(c.id) === category)?.label ?? "All categories";
  const filterUi = (
    <details className="rounded-xl border">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{friendlyDate(from)} – {friendlyDate(to)}</span>
          <span className="text-muted-foreground block text-xs">{chosen}</span>
        </span>
        <span className="text-primary font-medium">Change</span>
        <ChevronDown className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </summary>
      <form method="get" className="flex flex-wrap items-end gap-3 border-t p-3">
        <div className="w-full sm:w-auto sm:min-w-44 sm:flex-1">
          <DateBox name="from" label="From" defaultValue={from} today={today} />
        </div>
        <div className="w-full sm:w-auto sm:min-w-44 sm:flex-1">
          <DateBox name="to" label="To" defaultValue={to} today={today} />
        </div>
        <div className="min-w-44 flex-1">
          <SelectBox
            name="category" label="Category" defaultValue={category ?? ""}
            options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: String(c.id), label: c.label }))]}
          />
        </div>
        <Button type="submit" className="min-h-11">Show</Button>
      </form>
    </details>
  );

  return (
    <IncomeScreen
      // A filter change is a fresh server render; keying on it remounts the screen instead of syncing props into state (rule 17).
      key={`${from}|${to}|${category ?? ""}`}
      rows={rows}
      categories={categories}
      receivers={receivers}
      canCancel={user.role === "ADMIN"}
      today={today}
      defaultReceiverId={receivers.some((r) => r.id === user.id) ? user.id : ""}
      totals={{ cash: formatCents(t.cash), bank: formatCents(t.bank), live: t.cashRows + t.bankRows }}
      filterUi={filterUi}
      categoriesLink={
        user.role === "ADMIN" ? (
          <Link href="/other-incomes/categories" className="text-primary inline-flex min-h-11 items-center text-sm font-medium">
            Categories
          </Link>
        ) : null
      }
    />
  );
}
