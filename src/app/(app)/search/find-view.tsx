import Link from "next/link";
import { ArrowLeft, Ban, CheckCircle2, CircleAlert, MinusCircle, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { FindFilters, FindResult, MonthStatus } from "@/lib/find-students";

import { FilterSheet, type FilterOptions } from "./find-filters";
import { FindPdfButton } from "./find-pdf-button";
import { clearFilters, findHref, PAYMENTS_TAB, SEARCH_START, withoutParam, type FindParams } from "./links";

/**
 * Search v2 — Find a student. Server-rendered: the box is a plain GET form and every filter is a searchParam (rule 17),
 * so a search is a fresh render that works before any script has loaded; only the Filters pull-up is a client part.
 * Each row opens the student's profile, as before. Nothing here writes.
 */

const STATUS: Record<MonthStatus, { word: string; cls: string; Icon: typeof CheckCircle2 }> = {
  paid: { word: "Paid", cls: "border-emerald-700 bg-emerald-50 text-emerald-900", Icon: CheckCircle2 },
  owes: { word: "Owes", cls: "border-red-700 bg-red-50 text-red-900", Icon: CircleAlert },
  free: { word: "Free", cls: "border-slate-500 bg-slate-100 text-slate-800", Icon: MinusCircle },
};

const STATUS_FILTER_WORD = { active: "Active", owes: "Owes this month", free: "Free" } as const;

export function FindView({
  params,
  filters,
  result,
  options,
  show,
  monthLabel,
}: {
  params: FindParams;
  filters: FindFilters;
  result: FindResult;
  options: FilterOptions;
  show: number;
  monthLabel: string;
}) {
  const chips: { key: keyof FindParams; label: string }[] = [];
  if (filters.school) chips.push({ key: "school", label: `School: ${filters.school}` });
  if (filters.gradeId) chips.push({ key: "year", label: `Year: ${options.grades.find((g) => g.id === filters.gradeId)?.label ?? filters.gradeId}` });
  if (filters.courseId) chips.push({ key: "course", label: `Course: ${options.courses.find((c) => c.id === filters.courseId)?.label ?? filters.courseId}` });
  if (filters.status) chips.push({ key: "status", label: STATUS_FILTER_WORD[filters.status] });

  const exact = result.hits.filter((h) => !h.close);
  const close = result.hits.filter((h) => h.close);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button asChild variant="ghost" className="-ml-3 h-11 px-3">
          <Link href={SEARCH_START}><ArrowLeft className="size-4" aria-hidden /> Back</Link>
        </Button>
        <Button asChild variant="ghost" className="h-11 px-3">
          <Link href={PAYMENTS_TAB}>Payments search</Link>
        </Button>
      </div>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Find a student</h1>
        <p className="text-muted-foreground mt-1 text-sm">Name in any order, part of a card number, or the last digits of a phone.</p>
      </div>

      {/* keyed on the search (rule 17): a new search remounts the box with its own default */}
      <form key={JSON.stringify(params)} method="get" action="/search" className="flex gap-2" role="search">
        <input type="hidden" name="view" value="find" />
        {(["school", "year", "course", "status"] as const).map((k) => (params[k] ? <input key={k} type="hidden" name={k} value={params[k]} /> : null))}
        <label htmlFor="find-q" className="sr-only">Name or number</label>
        <input
          id="find-q"
          name="q"
          type="search"
          defaultValue={params.q ?? ""}
          placeholder="Name or number"
          autoComplete="off"
          spellCheck={false}
          className="border-input bg-background h-12 min-w-0 flex-1 rounded-xl border px-3 text-base shadow-xs"
        />
        <Button type="submit" className="h-12 w-12 shrink-0 p-0" aria-label="Search">
          <Search className="size-5" aria-hidden />
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <FilterSheet params={params} options={options} active={chips.length} />
        {chips.map((c) => (
          <Link
            key={c.key}
            href={withoutParam(params, c.key)}
            aria-label={`Remove filter ${c.label}`}
            className="bg-secondary text-secondary-foreground inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full px-3 text-sm font-medium"
          >
            <span className="truncate">{c.label}</span>
            <X className="size-4 shrink-0" aria-hidden />
          </Link>
        ))}
        {chips.length > 1 && (
          <Link href={clearFilters(params)} className="text-primary inline-flex min-h-11 items-center px-2 text-sm font-medium underline-offset-4 hover:underline">
            Clear all
          </Link>
        )}
      </div>

      {!result.searched ? (
        <p className="bg-secondary text-secondary-foreground rounded-xl px-4 py-3 text-sm">
          Type a name or a number, or choose a filter.
        </p>
      ) : result.total === 0 ? (
        <div className="rounded-xl border border-dashed p-6 text-center">
          <Ban className="text-muted-foreground mx-auto size-8" aria-hidden />
          <p className="mt-2 font-medium">No students match.</p>
          <p className="text-muted-foreground mt-1 text-sm">Check the spelling, type fewer letters{chips.length ? ", or remove a filter" : ""}.</p>
          {chips.length > 0 && (
            <Button asChild variant="outline" className="mt-3 h-11">
              <Link href={clearFilters(params)}>Clear all filters</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground min-w-0 text-sm">
              {result.total} {result.total === 1 ? "student" : "students"}
              {result.total > result.hits.length ? `, showing the first ${result.hits.length}` : ""} · status for {monthLabel}
            </p>
            <FindPdfButton params={params} summary={[params.q ? `Name or number: ${params.q}` : null, ...chips.map((c) => c.label)].filter(Boolean).join(" · ") || "All students"} />
          </div>
          {exact.length > 0 && <Rows hits={exact} />}
          {close.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Close names</h2>
              <p className="text-muted-foreground text-xs">One or two letters different from what was typed.</p>
              <Rows hits={close} />
            </section>
          )}
          {result.total > result.hits.length && show < 500 && (
            <Button asChild variant="outline" className="h-12 w-full">
              <Link href={findHref({ ...params, show: String(show + 50) })} scroll={false}>Show more</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Rows({ hits }: { hits: FindResult["hits"] }) {
  return (
    <ul className="divide-y rounded-xl border">
      {hits.map((h) => {
        const s = STATUS[h.status];
        const line = [h.cardNumber ?? "No card number", h.school, h.year].filter(Boolean).join(" · ");
        return (
          <li key={h.id}>
            <Link href={`/students/${h.id}`} className="flex min-h-16 items-center gap-3 px-3 py-2">
              <span className="bg-secondary text-primary grid size-12 shrink-0 place-items-center overflow-hidden rounded-full text-base font-semibold">
                {h.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={h.photoUrl} alt="" className="size-full object-cover" loading="lazy" />
                ) : (
                  initials(h.name)
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{h.name}</span>
                <span className="text-muted-foreground block text-xs break-words">{line}</span>
              </span>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${s.cls}`}>
                <s.Icon className="size-3.5" aria-hidden />
                {s.word}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => [...w][0])
    .join("")
    .toUpperCase();
