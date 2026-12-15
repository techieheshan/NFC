"use client";

import { useState } from "react";
import { ArrowLeft, Check, Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accentColor } from "@/lib/day-colors";

import type { CourseOption, TeacherOption } from "./actions";

/**
 * The "add courses" screen of the combo form: pick a teacher, then tap their courses on or off; or search everything at once.
 * It never sets a fee — the form does that, and shows every fee again before saving.
 */
export function CourseChooser({
  courses,
  teachers,
  picked,
  onToggle,
  onDone,
}: {
  courses: CourseOption[];
  teachers: TeacherOption[];
  picked: ReadonlySet<number>;
  onToggle: (course: CourseOption) => void;
  onDone: () => void;
}) {
  const [query, setQuery] = useState("");
  const [teacherId, setTeacherId] = useState<number | null>(null);

  // Only active teachers are offered, as before; their courses are the only ones listed or searched.
  const offered = new Set(teachers.map((t) => t.id));
  const pool = courses.filter((c) => offered.has(c.teacherId));
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? pool.filter((c) => words.every((w) => `${c.label} ${c.teacher}`.toLowerCase().includes(w))) : null;
  const withCourses = teachers
    .map((t) => ({ ...t, courses: pool.filter((c) => c.teacherId === t.id) }))
    .filter((t) => t.courses.length > 0);
  const current = withCourses.find((t) => t.id === teacherId) ?? null;

  const card = (c: CourseOption) => {
    const on = picked.has(c.id);
    const col = accentColor(c.teacherId);
    return (
      <li key={c.id}>
        <button
          type="button"
          aria-pressed={on}
          onClick={() => onToggle(c)}
          className="focus-visible:ring-ring flex min-h-20 w-full items-center gap-3 rounded-2xl border-2 p-3 text-left focus-visible:ring-2 focus-visible:outline-none"
          style={on ? { backgroundColor: col.tint, borderColor: col.solid } : { backgroundColor: "#ffffff", borderColor: "#e4e1ea" }}
        >
          <span
            className="grid size-9 shrink-0 place-items-center rounded-full border-2"
            style={on ? { backgroundColor: col.solid, borderColor: col.solid, color: "#ffffff" } : { borderColor: col.edge, color: col.solid }}
          >
            {on ? <Check className="size-5" aria-hidden /> : <Plus className="size-5" aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base leading-snug font-semibold break-words">{c.label}</span>
            <span className="text-muted-foreground block text-sm">{c.teacher}</span>
            <span className="mt-0.5 block text-sm font-bold tabular-nums">Fee {c.defaultFee}</span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-4 left-3 size-4" aria-hidden />
        <Input
          type="search"
          aria-label="Search course or teacher"
          placeholder="Search course or teacher"
          className="h-12 pl-9 text-base"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {found ? (
        <ul className="space-y-2">
          {found.map(card)}
          {found.length === 0 && <li className="text-muted-foreground p-3 text-sm">Nothing matches “{query}”.</li>}
        </ul>
      ) : current ? (
        <>
          <Button type="button" variant="outline" className="h-11 gap-2 self-start" onClick={() => setTeacherId(null)}>
            <ArrowLeft className="size-4" aria-hidden />
            All teachers
          </Button>
          <h3 className="text-base font-semibold">{current.name}</h3>
          <ul className="space-y-2">{current.courses.map(card)}</ul>
        </>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">Whose course?</p>
          <ul className="grid grid-cols-2 gap-2">
            {withCourses.map((t) => {
              const col = accentColor(t.id);
              const added = t.courses.filter((c) => picked.has(c.id)).length;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setTeacherId(t.id)}
                    className="focus-visible:ring-ring flex h-full min-h-24 w-full flex-col items-start justify-between gap-1 rounded-2xl border-2 p-3 text-left focus-visible:ring-2 focus-visible:outline-none"
                    style={{ backgroundColor: col.tint, borderColor: col.edge, color: col.ink }}
                  >
                    <span className="text-sm leading-tight font-bold break-words">{t.name}</span>
                    <span className="text-xs font-medium">
                      {t.courses.length} {t.courses.length === 1 ? "course" : "courses"}
                      {added > 0 && ` · ${added} added`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {withCourses.length === 0 && <p className="text-muted-foreground text-sm">There are no active courses.</p>}
        </>
      )}

      <div className="bg-popover sticky -bottom-4 -mx-4 mt-auto -mb-4 border-t p-3">
        <Button type="button" className="h-12 w-full text-base" onClick={onDone}>
          Done · {picked.size} {picked.size === 1 ? "course" : "courses"} in the combo
        </Button>
      </div>
    </div>
  );
}
