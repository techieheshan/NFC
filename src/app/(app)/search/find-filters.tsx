"use client";

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

import { countFindStudents } from "./actions";
import { clearFilters, type FindParams } from "./links";

export type FilterOptions = {
  schools: string[];
  grades: { id: number; label: string }[];
  courses: { id: number; label: string }[];
};

const FIELD = "border-input bg-background h-12 w-full rounded-xl border px-3 text-base shadow-xs";
const STATUSES = [
  { value: "", label: "Everyone" },
  { value: "active", label: "Active (in a class now)" },
  { value: "owes", label: "Owes this month" },
  { value: "free", label: "Free" },
];

/**
 * The Filters pull-up of Find a student: School, Year, Course and Status. A plain GET form (the filters are
 * searchParams, rule 17); while it is open, the button says how many students the chosen filters would show, from the
 * guarded read-only `countFindStudents` — the same rules as the list, so the number cannot disagree with it.
 */
export function FilterSheet({ params, options, active }: { params: FindParams; options: FilterOptions; active: number }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const seq = useRef(0);

  const recount = () => {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const get = (k: string) => (data.get(k) as string | null) ?? undefined;
    const mine = ++seq.current;
    setCount(null);
    countFindStudents({ q: get("q"), school: get("school"), year: get("year"), course: get("course"), status: get("status") })
      .then((n) => {
        if (mine === seq.current) setCount(n);
      })
      .catch(() => {
        if (mine === seq.current) setCount(null);
      });
  };

  // count once when the pull-up opens (the form is in the DOM only then)
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(recount, 0);
    return () => clearTimeout(t);
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" className="h-11 gap-2">
          <SlidersHorizontal className="size-4" aria-hidden />
          Filters{active > 0 ? ` (${active})` : ""}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[90%] overflow-y-auto rounded-t-2xl pb-4">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Choose any of these; they all apply together.</SheetDescription>
        </SheetHeader>
        <form ref={formRef} method="get" action="/search" onChange={recount} className="space-y-4 px-4">
          <input type="hidden" name="view" value="find" />
          {params.q && <input type="hidden" name="q" value={params.q} />}
          <div className="space-y-1.5">
            <label htmlFor="f-school" className="block text-sm font-medium">School</label>
            <select id="f-school" name="school" className={FIELD} defaultValue={params.school ?? ""}>
              <option value="">Any school</option>
              {options.schools.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="f-year" className="block text-sm font-medium">Year</label>
            <select id="f-year" name="year" className={FIELD} defaultValue={params.year ?? ""}>
              <option value="">Any year</option>
              {options.grades.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="f-course" className="block text-sm font-medium">Course</label>
            <select id="f-course" name="course" className={FIELD} defaultValue={params.course ?? ""}>
              <option value="">Any course</option>
              {options.courses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 block text-sm font-medium">Status</legend>
            <div className="grid grid-cols-2 gap-2">
              {STATUSES.map((s) => (
                <label key={s.value} className="has-checked:border-primary has-checked:bg-secondary flex min-h-12 items-center gap-2 rounded-xl border px-3 text-sm">
                  <input type="radio" name="status" value={s.value} defaultChecked={(params.status ?? "") === s.value} className="size-5 shrink-0" />
                  {s.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button asChild variant="outline" className="h-12">
              <a href={clearFilters(params)}>Clear all</a>
            </Button>
            <Button type="submit" className="h-12">
              {count === null ? "Show students" : `Show ${count} ${count === 1 ? "student" : "students"}`}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
