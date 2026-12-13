"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Check } from "lucide-react";

import { CalendarSheet, MonthSheet, Sheet, Trigger } from "@/app/(app)/reports/_ui/pickers";
import { Input } from "@/components/ui/input";
import { MONTH_LONG } from "@/lib/calendar-grid";
import { friendlyDate } from "@/lib/friendly-date";
import { hasWords, searchWords } from "@/lib/student-list-view";

/*
 * Choice boxes for ordinary GET forms, in place of <select>, date and month inputs (Android draws those as its own black
 * or grey boxes). Each keeps a hidden input with the SAME name and value format, so the server receives what it always
 * did. Each is keyed on its starting value (rule 17): a new address is a fresh box, never a prop copied into state.
 */

export type BoxOption = { value: string; label: string };

/** Holds the value and, when `submit` is set, sends the form as soon as something else is chosen. */
function useBoxValue(initial: string, submit?: boolean, onPick?: () => void) {
  const [value, setValue] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  const pick = (next: string) => {
    flushSync(() => setValue(next));
    if (submit && next !== value) input.current?.form?.requestSubmit();
    onPick?.();
  };
  return { value, input, pick };
}

type SelectProps = {
  name: string;
  label: string;
  /** The same choices the <select> had, the "all of them" one included, in the same order. */
  options: BoxOption[];
  defaultValue: string;
  icon?: "teacher" | "course" | "list";
  /** For a box that sits outside its form. */
  form?: string;
  submit?: boolean;
  onPick?: () => void;
};

export function SelectBox(props: SelectProps) {
  return <SelectInner key={props.defaultValue} {...props} />;
}

function SelectInner({ name, label, options, defaultValue, icon = "list", form, submit, onPick }: SelectProps) {
  // A <select> whose value matches nothing shows its first choice and sends that one; so does this.
  const initial = options.some((o) => o.value === defaultValue) ? defaultValue : (options[0]?.value ?? "");
  const { value, input, pick } = useBoxValue(initial, submit, onPick);
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const listed = options.filter((o) => hasWords(o.label, words));
  return (
    <div className="min-w-0">
      <input ref={input} type="hidden" name={name} value={value} form={form} />
      <Sheet
        title={label}
        hint="Tap one."
        trigger={<Trigger wrap icon={icon} label={label} value={options.find((o) => o.value === value)?.label ?? "—"} onPointerDown={() => setQuery("")} />}
      >
        {(close) => (
          <>
            {options.length > 8 && (
              <Input type="search" aria-label="Search this list" placeholder="Search" className="h-12 shrink-0 text-base" value={query} onChange={(e) => setQuery(e.target.value)} />
            )}
            <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
              {listed.map((o) => {
                const on = o.value === value;
                return (
                  <li key={o.value}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => { close(); pick(o.value); }}
                      className={`flex min-h-12 w-full items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-sm font-bold text-[#4a1f7d] ${on ? "border-[#6b2fb3] bg-[#f1e8fb]" : "border-[#f1e8fb] bg-[#f7f3fd]"}`}
                    >
                      <span className="min-w-0 flex-1 break-words">{o.label}</span>
                      {on && <Check className="size-5 shrink-0" aria-hidden />}
                    </button>
                  </li>
                );
              })}
              {listed.length === 0 && <li className="text-muted-foreground p-3 text-sm">Nothing matches.</li>}
            </ul>
          </>
        )}
      </Sheet>
    </div>
  );
}

type DateProps = {
  name: string;
  label: string;
  /** YYYY-MM-DD, or "" for no date. */
  defaultValue: string;
  /** Colombo today, from the server: the month shown when no day is chosen. */
  today: string;
  max?: string;
  /** Offer "No date", for a filter that may be left empty. */
  optional?: boolean;
  submit?: boolean;
};

export function DateBox(props: DateProps) {
  return <DateInner key={props.defaultValue} {...props} />;
}

function DateInner({ name, label, defaultValue, today, max, optional, submit }: DateProps) {
  const { value, input, pick } = useBoxValue(defaultValue, submit);
  return (
    <div className="min-w-0">
      <input ref={input} type="hidden" name={name} value={value} />
      <CalendarSheet
        value={value}
        start={today}
        max={max}
        title={label}
        hint="Tap a day."
        onPick={pick}
        onClear={optional ? () => pick("") : undefined}
        trigger={<Trigger wrap icon="date" label={label} value={value ? friendlyDate(value) : "Any date"} />}
      />
    </div>
  );
}

type MonthProps = {
  name: string;
  label: string;
  /** YYYY-MM */
  defaultValue: string;
};

export function MonthBox(props: MonthProps) {
  return <MonthInner key={props.defaultValue} {...props} />;
}

function MonthInner({ name, label, defaultValue }: MonthProps) {
  const { value, input, pick } = useBoxValue(defaultValue);
  const [year, month] = value.split("-").map(Number);
  const text = `${MONTH_LONG[month - 1]} ${year}`;
  return (
    <div className="min-w-0">
      <input ref={input} type="hidden" name={name} value={value} />
      <MonthSheet
        year={year}
        month={month}
        label={text}
        sub={label}
        hint="Tap a month."
        onPick={pick}
        trigger={<Trigger wrap icon="date" label={label} value={text} />}
      />
    </div>
  );
}
