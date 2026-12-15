"use client";

import { cloneElement, useState } from "react";
import Link from "next/link";
import { BookOpen, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Clock, ListFilter, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MONTH_LONG, MONTH_SHORT, monthGrid } from "@/lib/calendar-grid";
import { accentColor } from "@/lib/day-colors";
import { friendlyDate } from "@/lib/friendly-date";
import { hrefWith } from "@/lib/report-href";
import { hasWords, monthKey, searchWords } from "@/lib/student-list-view";

/*
 * The report pages' own month, date and name lists: Android draws a native <select> or month box as a black list that
 * no stylesheet can change. Every choice is a plain link, so the server builds the report from the address. The server
 * pages pass plain data only (a path and the filters to keep).
 */

const ICONS = { teacher: UserRound, course: BookOpen, date: CalendarDays, list: ListFilter, time: Clock } as const;
type Keep = Record<string, string | number | null | undefined>;

export function Sheet({
  trigger,
  title,
  hint,
  children,
  beside,
}: {
  trigger: React.ReactNode;
  title: string;
  hint: string;
  children: (close: () => void) => React.ReactNode;
  /** A second button that shares Close's row, so a tall sheet still fits a short screen. */
  beside?: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent showCloseButton={false} className="flex max-h-full flex-col gap-3 sm:max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div>
          <DialogTitle className="text-lg font-bold">{title}</DialogTitle>
          <DialogDescription className="text-muted-foreground text-sm">{hint}</DialogDescription>
        </div>
        {children(() => setOpen(false))}
        <div className="flex shrink-0 gap-2">
          {beside?.(() => setOpen(false))}
          <Button variant="outline" className="h-12 flex-1" onClick={() => setOpen(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A two-line "label over value" button that opens a sheet. */
export function Trigger({
  icon,
  label,
  value,
  wrap,
  bare,
  ...props
}: { icon: keyof typeof ICONS; label: string; value: string; /** Show a long value on two lines instead of cutting it. */ wrap?: boolean; /** No arrow, for a narrow box. */ bare?: boolean } & React.ComponentProps<"button">) {
  const Icon = ICONS[icon];
  return (
    <button
      type="button"
      {...props}
      className="focus-visible:ring-ring flex min-h-12 w-full min-w-0 items-center gap-2 rounded-2xl border bg-[#f7f3fd] px-2.5 py-1.5 text-left focus-visible:ring-2 focus-visible:outline-none"
    >
      <Icon className="size-5 shrink-0 text-[#6b2fb3]" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="text-muted-foreground block text-[11px] leading-tight">{label}</span>
        <span className={`block text-sm font-semibold ${wrap ? "break-words" : "truncate"}`}>{value}</span>
      </span>
      {!bare && <ChevronDown className="size-4 shrink-0" aria-hidden />}
    </button>
  );
}

export type Option = { id: number; title: string; sub?: string };

/** A searchable list of coloured rows; the first row means "all of them". */
export function Choices({ options, chosen, allLabel, href, close }: { options: Option[]; chosen?: number; allLabel: string; href: (id?: number) => string; close: () => void }) {
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const listed = options.filter((o) => hasWords(`${o.title} ${o.sub ?? ""}`, words));
  const row = (key: string, to: string, on: boolean, title: string, sub: string | undefined, style: React.CSSProperties) => (
    <li key={key}>
      <Link href={to} onClick={close} aria-current={on ? "true" : undefined} className="flex min-h-12 items-center gap-2 rounded-2xl border-2 px-3 py-2" style={style}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-snug font-bold break-words">{title}</span>
          {sub && <span className="block text-xs break-words">{sub}</span>}
        </span>
        {on && <Check className="size-5 shrink-0" aria-hidden />}
      </Link>
    </li>
  );
  return (
    <>
      {options.length > 6 && (
        <Input type="search" aria-label="Search this list" placeholder="Search" className="h-12 shrink-0 text-base" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}
      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
        {words.length === 0 && row("all", href(undefined), chosen === undefined, allLabel, undefined, { backgroundColor: "#f1e8fb", borderColor: chosen === undefined ? "#6b2fb3" : "#f1e8fb", color: "#4a1f7d" })}
        {listed.map((o) => {
          const col = accentColor(o.id);
          return row(String(o.id), href(o.id), chosen === o.id, o.title, o.sub, { backgroundColor: col.tint, borderColor: chosen === o.id ? col.solid : col.tint, color: col.ink });
        })}
        {listed.length === 0 && <li className="text-muted-foreground p-3 text-sm">Nothing matches.</li>}
      </ul>
    </>
  );
}

/** A teacher or course list that puts the choice in the address as `param`, keeping the filters in `keep`. */
export function NamePicker({
  icon,
  label,
  title,
  hint,
  allLabel,
  options,
  chosen,
  path,
  param,
  keep,
}: {
  icon: "teacher" | "course";
  label: string;
  title: string;
  hint: string;
  allLabel: string;
  options: Option[];
  chosen?: number;
  path: string;
  param: string;
  keep?: Keep;
}) {
  return (
    <Sheet title={title} hint={hint} trigger={<Trigger icon={icon} label={label} value={options.find((o) => o.id === chosen)?.title ?? allLabel} />}>
      {(close) => <Choices options={options} chosen={chosen} allLabel={allLabel} href={(id) => hrefWith(path, { ...keep, [param]: id })} close={close} />}
    </Sheet>
  );
}

/** The month between the two arrows: tap it for a year of months. */
export function MonthSheet({
  year,
  month,
  label,
  sub,
  hint,
  hrefFor,
  onPick,
  trigger,
  min,
  max,
}: {
  year: number;
  month: number;
  label: string;
  sub: string;
  hint: string;
  hrefFor?: (key: string) => string;
  onPick?: (key: string) => void;
  /** Replaces the big month button. */
  trigger?: React.ReactElement<React.ComponentProps<"button">>;
  /** YYYY-MM limits for a form (buttons only). */
  min?: string;
  max?: string;
}) {
  const [shownYear, setShownYear] = useState(year);
  return (
    <Sheet
      title="Choose a month"
      hint={hint}
      trigger={
        trigger ? (
          cloneElement(trigger, { onClick: () => setShownYear(year) })
        ) : (
        <button
          type="button"
          onClick={() => setShownYear(year)}
          className="focus-visible:ring-ring min-h-11 min-w-0 flex-1 rounded-xl border bg-white px-2 py-1 text-center focus-visible:ring-2 focus-visible:outline-none"
        >
          <span className="flex items-center justify-center gap-1 text-lg leading-tight font-bold">
            {label}
            <ChevronDown className="size-4" aria-hidden />
          </span>
          <span className="text-muted-foreground block text-xs">{sub}</span>
        </button>
        )
      }
    >
      {(close) => (
        <>
          <div className="flex items-center gap-2">
            <Button variant="outline" className="size-11 p-0" aria-label="Earlier year" disabled={shownYear <= 2000} onClick={() => setShownYear(shownYear - 1)}>
              <ChevronLeft className="size-5" aria-hidden />
            </Button>
            <p className="flex-1 text-center text-xl font-bold tabular-nums">{shownYear}</p>
            <Button variant="outline" className="size-11 p-0" aria-label="Later year" disabled={shownYear >= 2100} onClick={() => setShownYear(shownYear + 1)}>
              <ChevronRight className="size-5" aria-hidden />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {MONTH_SHORT.map((name, i) => {
              const chosen = shownYear === year && i + 1 === month;
              const cls = `grid h-14 place-items-center rounded-2xl border-2 text-base font-bold ${chosen ? "border-[#6b2fb3] bg-[#6b2fb3] text-white" : "border-[#f1e8fb] bg-[#f1e8fb] text-[#4a1f7d]"}`;
              return hrefFor ? (
                <Link key={name} href={hrefFor(monthKey(shownYear, i + 1))} onClick={close} aria-current={chosen ? "true" : undefined} className={cls}>
                  {name}
                </Link>
              ) : (
                <button
                  key={name} type="button" aria-pressed={chosen} className={`${cls} disabled:opacity-30`}
                  disabled={(min !== undefined && monthKey(shownYear, i + 1) < min) || (max !== undefined && monthKey(shownYear, i + 1) > max)}
                  onClick={() => { onPick?.(monthKey(shownYear, i + 1)); close(); }}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}

export function MonthPicker({ path, keep, ...rest }: { year: number; month: number; label: string; sub: string; hint: string; path: string; keep?: Keep }) {
  return <MonthSheet {...rest} hrefFor={(key) => hrefWith(path, { month: key, ...keep })} />;
}

/** A calendar inside a sheet. Each day is a link (`hrefFor`) or a button (`onPick`). */
export function CalendarSheet({
  value,
  title,
  hint,
  trigger,
  hrefFor,
  onPick,
  start,
  max,
  onClear,
}: {
  /** The chosen day, or "" when there is none (then give `start`). */
  value: string;
  title: string;
  hint: string;
  trigger: React.ReactNode;
  hrefFor?: (date: string) => string;
  onPick?: (date: string) => void;
  start?: string;
  max?: string;
  onClear?: () => void;
}) {
  const [y0, m0] = (value || start || "").split("-").map(Number);
  const [shown, setShown] = useState({ year: y0, month: m0 });
  const step = (delta: number) => {
    const n = shown.month - 1 + delta;
    const year = shown.year + Math.floor(n / 12);
    if (year >= 1950 && year <= 2100) setShown({ year, month: ((n % 12) + 12) % 12 + 1 });
  };
  const cell = "grid h-10 min-w-0 place-items-center rounded-xl text-sm font-semibold tabular-nums";
  return (
    <Sheet
      title={title}
      hint={hint}
      trigger={trigger}
      beside={onClear && ((close) => <Button variant="outline" className="h-12 flex-1" onClick={() => { onClear(); close(); }}>No date</Button>)}
    >
      {(close) => (
        <>
          <div className="flex items-center gap-1">
            <Button variant="outline" className="h-11 w-10 p-0" aria-label="Earlier year" onClick={() => step(-12)}>
              <ChevronsLeft className="size-5" aria-hidden />
            </Button>
            <Button variant="outline" className="h-11 w-10 p-0" aria-label="Earlier month" onClick={() => step(-1)}>
              <ChevronLeft className="size-5" aria-hidden />
            </Button>
            <p className="min-w-0 flex-1 text-center text-base font-bold whitespace-nowrap">{MONTH_LONG[shown.month - 1]} {shown.year}</p>
            <Button variant="outline" className="h-11 w-10 p-0" aria-label="Later month" onClick={() => step(1)}>
              <ChevronRight className="size-5" aria-hidden />
            </Button>
            <Button variant="outline" className="h-11 w-10 p-0" aria-label="Later year" onClick={() => step(12)}>
              <ChevronsRight className="size-5" aria-hidden />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => <span key={d} className="text-muted-foreground text-center text-xs font-bold">{d}</span>)}
            {monthGrid(shown.year, shown.month).map((d, i) => {
              if (!d) return <span key={i} />;
              const on = d === value;
              const cls = `${cell} ${on ? "bg-[#6b2fb3] text-white" : "bg-[#f1e8fb] text-[#4a1f7d]"}`;
              return hrefFor ? (
                <Link key={d} href={hrefFor(d)} onClick={close} aria-current={on ? "date" : undefined} aria-label={friendlyDate(d)} className={cls}>{Number(d.slice(8))}</Link>
              ) : (
                <button key={d} type="button" disabled={max !== undefined && d > max} onClick={() => { onPick?.(d); close(); }} aria-pressed={on} aria-label={friendlyDate(d)} className={`${cls} disabled:opacity-30`}>{Number(d.slice(8))}</button>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** The week between the two arrows: tap it, pick any day, and that day's week is shown. */
export function WeekPicker({ date, label, path, keep }: { date: string; label: string; path: string; keep?: Keep }) {
  return (
    <CalendarSheet
      key={date}
      value={date}
      title="Choose a week"
      hint="Tap any day; its week is shown."
      hrefFor={(d) => hrefWith(path, { date: d, ...keep })}
      trigger={
        <button type="button" className="focus-visible:ring-ring min-h-11 min-w-0 flex-1 rounded-xl border bg-white px-2 py-1 text-center focus-visible:ring-2 focus-visible:outline-none">
          <span className="flex items-center justify-center gap-1 text-base leading-tight font-bold">
            {label}
            <ChevronDown className="size-4 shrink-0" aria-hidden />
          </span>
          <span className="text-muted-foreground block text-xs">Week</span>
        </button>
      }
    />
  );
}
