"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";

export type CourseOption = { id: number; label: string };

/**
 * Searchable course choice. A plain <select> becomes unusable once an institute has dozens of courses, so the list opens INSIDE the
 * form (no floating popover to squeeze on a phone) with a search box, and still submits a normal hidden `courseId` field.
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
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<number | null>(defaultValue ?? null);

  const selected = courses.find((c) => c.id === value);

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={value ?? ""} />

      <button
        type="button"
        aria-expanded={open}
        aria-label={selected ? `Course: ${selected.label}. Tap to change.` : "Choose a course"}
        onClick={() => setOpen((o) => !o)}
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

      {open && (
        <Command className="rounded-xl border">
          <CommandInput placeholder="Search courses…" />
          <CommandList className="max-h-64">
            <CommandEmpty>No course found.</CommandEmpty>
            <CommandGroup>
              {courses.map((course) => (
                <CommandItem
                  key={course.id}
                  // Searching matches the label, not the numeric id.
                  value={course.label}
                  className="min-h-11"
                  onSelect={() => {
                    setValue(course.id);
                    setOpen(false);
                  }}
                >
                  <Check className={cn("size-4", course.id === value ? "opacity-100" : "opacity-0")} aria-hidden />
                  <span className="break-words">{course.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      )}
    </div>
  );
}
