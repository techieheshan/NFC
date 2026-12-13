"use client";

import { useState } from "react";
import { ArrowLeft, Check, ChevronsUpDown, Search } from "lucide-react";

import { Sheet } from "@/app/(app)/reports/_ui/pickers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accentColor } from "@/lib/day-colors";
import { cn } from "@/lib/utils";

export type CourseOption = { id: number; label: string; teacherId: number; teacher: string; gradeId: number; grade: string };

type By = "teacher" | "grade";

/**
 * Course choice for a real institute (hundreds of courses): tap a teacher or a grade, then the course; or search everything
 * at once. It still submits the same hidden `courseId` field.
 */
export function CoursePicker({
  courses,
  defaultValue,
  name = "courseId",
}: {
  courses: CourseOption[];
  defaultValue?: number;
  name?: string;
}) {
  const [value, setValue] = useState<number | null>(defaultValue ?? null);
  const [by, setBy] = useState<By>("teacher");
  const [group, setGroup] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  const selected = courses.find((c) => c.id === value);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? courses.filter((c) => words.every((w) => `${c.label} ${c.teacher} ${c.grade}`.toLowerCase().includes(w))) : null;

  const groups = new Map<number, { id: number; name: string; courses: CourseOption[] }>();
  for (const c of courses) {
    const id = by === "teacher" ? c.teacherId : c.gradeId;
    const g = groups.get(id) ?? { id, name: by === "teacher" ? c.teacher : c.grade, courses: [] };
    g.courses.push(c);
    groups.set(id, g);
  }
  const tiles = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
  const current = group === null ? null : (groups.get(group) ?? null);

  const card = (c: CourseOption, close: () => void) => {
    const on = c.id === value;
    const col = accentColor(c.teacherId);
    return (
      <li key={c.id}>
        <button
          type="button"
          aria-pressed={on}
          onClick={() => {
            setValue(c.id);
            close();
          }}
          className="focus-visible:ring-ring flex min-h-16 w-full items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none"
          style={{ backgroundColor: col.tint, borderColor: on ? col.solid : col.tint, color: col.ink }}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-base leading-snug font-bold break-words">{c.label}</span>
            <span className="block text-sm break-words">
              {c.teacher} · {c.grade}
            </span>
          </span>
          {on && <Check className="size-5 shrink-0" aria-hidden />}
        </button>
      </li>
    );
  };

  return (
    <div>
      <input type="hidden" name={name} value={value ?? ""} readOnly />
      <Sheet
        title="Choose a course"
        hint={by === "teacher" ? "Tap a teacher, then the course. Or search." : "Tap a grade, then the course. Or search."}
        trigger={
          <button
            type="button"
            aria-label={selected ? `Course: ${selected.label}. Tap to change.` : "Choose a course"}
            onClick={() => {
              setGroup(null);
              setQuery("");
            }}
            className={cn(
              "focus-visible:ring-ring flex min-h-14 w-full items-center gap-2 rounded-xl border-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none",
              selected ? "border-primary bg-[#f1e8fb]" : "border-dashed",
            )}
          >
            <span className={cn("min-w-0 flex-1 text-base font-semibold break-words", !selected && "text-muted-foreground font-medium")}>
              {selected ? selected.label : "Choose a course"}
            </span>
            <ChevronsUpDown className="size-5 shrink-0 opacity-50" aria-hidden />
          </button>
        }
      >
        {(close) => (
          <>
            <div className="relative shrink-0">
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

            {!found && !current && (
              <div className="grid shrink-0 grid-cols-2 gap-2" role="group" aria-label="List the courses">
                {(["teacher", "grade"] as const).map((k) => (
                  <Button key={k} type="button" variant={by === k ? "default" : "outline"} aria-pressed={by === k} className="h-11" onClick={() => setBy(k)}>
                    By {k}
                  </Button>
                ))}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto">
              {found ? (
                <ul className="space-y-2">
                  {found.map((c) => card(c, close))}
                  {found.length === 0 && <li className="text-muted-foreground p-3 text-sm">No course found.</li>}
                </ul>
              ) : current ? (
                <div className="space-y-2">
                  <Button type="button" variant="outline" className="h-11 gap-2" onClick={() => setGroup(null)}>
                    <ArrowLeft className="size-4" aria-hidden />
                    {by === "teacher" ? "All teachers" : "All grades"}
                  </Button>
                  <h3 className="text-base font-semibold">{current.name}</h3>
                  <ul className="space-y-2">{current.courses.map((c) => card(c, close))}</ul>
                </div>
              ) : (
                <ul className="grid grid-cols-2 gap-2">
                  {tiles.map((t) => {
                    const col = accentColor(t.id);
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => setGroup(t.id)}
                          className="focus-visible:ring-ring flex h-full min-h-20 w-full flex-col items-start justify-between gap-1 rounded-2xl border-2 p-3 text-left focus-visible:ring-2 focus-visible:outline-none"
                          style={{ backgroundColor: col.tint, borderColor: col.edge, color: col.ink }}
                        >
                          <span className="text-sm leading-tight font-bold break-words">{t.name}</span>
                          <span className="text-xs font-medium">
                            {t.courses.length} {t.courses.length === 1 ? "course" : "courses"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}
