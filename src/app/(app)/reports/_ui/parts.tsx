import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { hrefWith } from "@/lib/report-href";
import { monthKey, stepMonth } from "@/lib/student-list-view";

import { MonthPicker } from "./pickers";

/* Small pieces the report pages share. No hooks: server pages render them as they are. */

/** One line: the way back, then the title. The description is for wider screens only, so phones start on the report. */
export function ReportHeader({
  title,
  hint,
  sub,
  back = { href: "/reports", label: "Back to Reports" },
  action,
}: {
  title: string;
  hint?: string;
  /** Part of what is being looked at (a teacher's name), so it shows on phones too. */
  sub?: string;
  back?: { href: string; label: string };
  /** A small link or button at the right end of the line. */
  action?: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <Link
          href={back.href}
          aria-label={back.label}
          className="focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-xl bg-[#f1e8fb] text-[#4a1f7d] focus-visible:ring-2 focus-visible:outline-none"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl leading-tight font-semibold tracking-tight break-words">{title}</h1>
          {sub && <p className="text-muted-foreground text-sm break-words">{sub}</p>}
        </div>
        {action}
      </div>
      {hint && <p className="text-muted-foreground mt-1 hidden text-sm sm:block">{hint}</p>}
    </div>
  );
}

export function Arrow({ href, label, side }: { href: string | null; label: string; side: "left" | "right" }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  if (!href)
    return (
      <span className="grid size-11 shrink-0 place-items-center rounded-xl border opacity-40" aria-hidden>
        <Icon className="size-5" />
      </span>
    );
  return (
    <Button asChild variant="outline" className="size-11 shrink-0 p-0">
      <Link href={href} aria-label={label}>
        <Icon className="size-5" aria-hidden />
      </Link>
    </Button>
  );
}

/** ‹ Month › for a report that shows one month. `keep` is the other filters. */
export function MonthBar({
  year,
  month,
  label,
  sub,
  hint,
  path,
  keep,
}: {
  year: number;
  month: number;
  label: string;
  sub: string;
  hint: string;
  path: string;
  keep?: Record<string, string | number | null | undefined>;
}) {
  const to = (m: { year: number; month: number } | null) => (m ? hrefWith(path, { month: monthKey(m.year, m.month), ...keep }) : null);
  return (
    <nav aria-label="Month" data-month={monthKey(year, month)} className="flex items-center gap-2">
      <Arrow side="left" label="Previous month" href={to(stepMonth(year, month, -1))} />
      <MonthPicker year={year} month={month} label={label} sub={sub} hint={hint} path={path} keep={keep} />
      <Arrow side="right" label="Next month" href={to(stepMonth(year, month, 1))} />
    </nav>
  );
}

/** A row of choice buttons; the chosen one is filled. */
export function Chips({
  label,
  items,
  columns,
}: {
  label: string;
  columns: string;
  items: { text: string; href: string; on: boolean; solid?: string; tint?: string; ink?: string }[];
}) {
  return (
    <nav aria-label={label} className={`grid gap-1.5 ${columns}`}>
      {items.map((c) => (
        <Link
          key={c.href}
          href={c.href}
          aria-current={c.on ? "true" : undefined}
          className="focus-visible:ring-ring flex min-h-11 min-w-0 items-center justify-center rounded-xl border-2 px-1 text-center text-sm leading-tight font-bold break-words focus-visible:ring-2 focus-visible:outline-none"
          style={c.on ? { backgroundColor: c.solid ?? "#6b2fb3", borderColor: c.solid ?? "#6b2fb3", color: "#ffffff" } : { backgroundColor: c.tint ?? "#f1e8fb", borderColor: c.tint ?? "#f1e8fb", color: c.ink ?? "#4a1f7d" }}
        >
          {c.text}
        </Link>
      ))}
    </nav>
  );
}

/** A closed box showing what is chosen; tap it to open the rest. No script needed. */
export function Fold({ label, value, open, children }: { label: string; value: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group rounded-2xl border bg-[#f7f3fd]">
      <summary className="focus-visible:ring-ring flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-2xl px-3 py-1.5 focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground block text-[11px] leading-tight">{label}</span>
          <span className="block text-sm font-semibold break-words">{value}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 group-open:hidden" aria-hidden />
        <ChevronUp className="hidden size-4 shrink-0 group-open:block" aria-hidden />
      </summary>
      <div className="p-2 pt-1">{children}</div>
    </details>
  );
}

const TILE_COLORS = {
  purple: "bg-[#6b2fb3] text-white",
  green: "bg-[#e4f6ea] text-[#0f4f2c]",
  orange: "bg-[#ffead0] text-[#6a3200]",
  blue: "bg-[#e3eefc] text-[#123a6b]",
  slate: "bg-[#ebeaf0] text-[#3a3650]",
} as const;

/** A figure with its name, shown exactly as the server gave it. */
export function Tile({ label, value, color, wide }: { label: string; value: string | number; color: keyof typeof TILE_COLORS; wide?: boolean }) {
  return (
    <div data-tile={label} className={`min-w-0 rounded-2xl px-3 py-2 ${TILE_COLORS[color]} ${wide ? "col-span-2" : ""}`}>
      <p className={`leading-tight font-bold tabular-nums break-words ${wide ? "text-3xl" : "text-xl"}`}>{value}</p>
      <p className="text-xs font-semibold">{label}</p>
    </div>
  );
}

export function PdfLink({ href, label = "PDF or print" }: { href: string; label?: string }) {
  return (
    <Button asChild variant="outline" className="h-12 shrink-0 gap-1.5 rounded-xl px-4">
      <Link href={href} aria-label={label}>
        <FileText className="size-4" aria-hidden /> PDF
      </Link>
    </Button>
  );
}
