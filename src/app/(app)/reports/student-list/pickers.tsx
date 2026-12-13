"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, UserRound, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { accentColor } from "@/lib/day-colors";
import { courseTitle, hasWords, monthKey, searchWords, studentListHref, type ShowFilter } from "@/lib/student-list-view";

/*
 * Month, teacher and course for the Student list, as our own sheets: Android draws a native <select> as a black list
 * that no stylesheet can change. Every choice is a plain link, so the server builds the report from the address.
 */

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Where = { month: string; courseId?: number; teacherId?: number; show: ShowFilter };

function Sheet({
  trigger,
  title,
  hint,
  children,
}: {
  trigger: React.ReactNode;
  title: string;
  hint: string;
  children: (close: () => void) => React.ReactNode;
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
        <Button variant="outline" className="h-12 shrink-0" onClick={() => setOpen(false)}>Close</Button>
      </DialogContent>
    </Dialog>
  );
}

/** The month between the two arrows: tap it for a year of months. */
export function MonthPicker({ year, month, label, courseId, teacherId, show }: Omit<Where, "month"> & { year: number; month: number; label: string }) {
  const [shownYear, setShownYear] = useState(year);
  return (
    <Sheet
      title="Choose a month"
      hint="The month the fee is for."
      trigger={
        <button
          type="button"
          onClick={() => setShownYear(year)}
          className="focus-visible:ring-ring min-h-11 min-w-0 flex-1 rounded-xl border bg-white px-2 py-1 text-center focus-visible:ring-2 focus-visible:outline-none"
        >
          <span className="flex items-center justify-center gap-1 text-lg leading-tight font-bold">
            {label}
            <ChevronDown className="size-4" aria-hidden />
          </span>
          <span className="text-muted-foreground block text-xs">Billing month</span>
        </button>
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
            {MONTH_NAMES.map((name, i) => {
              const chosen = shownYear === year && i + 1 === month;
              return (
                <Link
                  key={name}
                  href={studentListHref({ month: monthKey(shownYear, i + 1), courseId, teacherId, show })}
                  onClick={close}
                  aria-current={chosen ? "true" : undefined}
                  className={`grid h-14 place-items-center rounded-2xl border-2 text-base font-bold ${chosen ? "border-[#6b2fb3] bg-[#6b2fb3] text-white" : "border-[#f1e8fb] bg-[#f1e8fb] text-[#4a1f7d]"}`}
                >
                  {name}
                </Link>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}

function Trigger({ icon: Icon, label, value, ...props }: { icon: LucideIcon; label: string; value: string } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className="focus-visible:ring-ring flex min-h-12 w-full min-w-0 items-center gap-2 rounded-2xl border bg-[#f7f3fd] px-2.5 py-1.5 text-left focus-visible:ring-2 focus-visible:outline-none"
    >
      <Icon className="size-5 shrink-0 text-[#6b2fb3]" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="text-muted-foreground block text-[11px] leading-tight">{label}</span>
        <span className="block text-sm leading-snug font-semibold break-words">{value}</span>
      </span>
      <ChevronDown className="size-4 shrink-0" aria-hidden />
    </button>
  );
}

type Option = { id: number; title: string; sub?: string };

/** A searchable list of coloured rows; the first row means "all of them". */
function Choices({ options, chosen, allLabel, href, close }: { options: Option[]; chosen?: number; allLabel: string; href: (id?: number) => string; close: () => void }) {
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

export function TeacherPicker({ teachers, teacherId, month, show }: { teachers: { id: number; name: string }[]; teacherId?: number; month: string; show: ShowFilter }) {
  return (
    <Sheet title="Choose a teacher" hint="Shows that teacher's courses." trigger={<Trigger icon={UserRound} label="Teacher" value={teachers.find((t) => t.id === teacherId)?.name ?? "All teachers"} />}>
      {(close) => (
        <Choices
          options={teachers.map((t) => ({ id: t.id, title: t.name }))}
          chosen={teacherId}
          allLabel="All teachers"
          href={(id) => studentListHref({ month, teacherId: id, show })}
          close={close}
        />
      )}
    </Sheet>
  );
}

export function CoursePicker({ courses, courseId, teacherId, month, show }: { courses: { id: number; name: string; teacher: string }[]; courseId?: number; teacherId?: number; month: string; show: ShowFilter }) {
  const options = courses.map((c) => ({ id: c.id, title: courseTitle(c.name, c.teacher), sub: c.teacher }));
  return (
    <Sheet title="Choose a course" hint="Shows that course's students." trigger={<Trigger icon={BookOpen} label="Course" value={options.find((o) => o.id === courseId)?.title ?? "All courses"} />}>
      {(close) => (
        <Choices options={options} chosen={courseId} allLabel="All courses" href={(id) => studentListHref({ month, courseId: id, teacherId, show })} close={close} />
      )}
    </Sheet>
  );
}
