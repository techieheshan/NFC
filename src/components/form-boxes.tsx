"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Check } from "lucide-react";

import { CalendarSheet, MonthSheet, Sheet, Trigger } from "@/app/(app)/reports/_ui/pickers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MONTH_LONG } from "@/lib/calendar-grid";
import { friendlyDate } from "@/lib/friendly-date";
import { hasWords, searchWords } from "@/lib/student-list-view";

/*
 * Choice boxes for forms, in place of <select>, date, month and time inputs (Android draws those as its own black or
 * grey boxes). Each keeps a hidden input with the SAME name and value format, so the server receives what it always did.
 * A box that keeps its own value is keyed on its starting value (rule 17): never a prop copied into state.
 * A hidden input is not checked by the browser ("required"): every server action behind these forms checks its fields.
 */

export type BoxOption = { value: string; label: string };

/**
 * A box either keeps its own value (give `defaultValue`; it is keyed on it) or follows the form's state (`value` +
 * `onChange`). `submit` sends the form as soon as something else is chosen.
 */
type ValueProps = {
  /** Field name; leave out for a box whose value the form reads from its own state. */
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  /** For a box that sits outside its form. */
  form?: string;
  submit?: boolean;
  onPick?: () => void;
  id?: string;
  invalid?: boolean;
};

const boxKey = (p: ValueProps) => (p.value === undefined ? p.defaultValue : "controlled");

function useBoxValue({ defaultValue = "", value: held, onChange, submit, onPick }: ValueProps) {
  const [own, setOwn] = useState(defaultValue);
  const value = held ?? own;
  const input = useRef<HTMLInputElement>(null);
  const pick = (next: string) => {
    flushSync(() => {
      setOwn(next);
      onChange?.(next);
    });
    if (submit && next !== value) input.current?.form?.requestSubmit();
    onPick?.();
  };
  return { value, input, pick };
}

function Hidden({ name, value, form, input }: { name?: string; value: string; form?: string; input: React.RefObject<HTMLInputElement | null> }) {
  // readOnly + value: the box owns it, and a form reset after an action leaves a hidden value alone
  return name ? <input ref={input} type="hidden" name={name} value={value} form={form} readOnly /> : null;
}

type SelectProps = ValueProps & {
  label: string;
  /** The same choices the <select> had, the "all of them" one included, in the same order. */
  options: BoxOption[];
  icon?: "teacher" | "course" | "list";
  /** Shown while nothing is chosen (the old disabled first option). Without it the first choice is taken, as a <select> does. */
  placeholder?: string;
};

export function SelectBox(props: SelectProps) {
  return <SelectInner key={boxKey(props)} {...props} />;
}

function SelectInner(props: SelectProps) {
  const { name, label, options, icon = "list", form, placeholder, id, invalid } = props;
  const box = useBoxValue(props);
  const known = options.some((o) => o.value === box.value);
  const value = known ? box.value : placeholder !== undefined ? "" : (options[0]?.value ?? "");
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const listed = options.filter((o) => hasWords(o.label, words));
  return (
    <div className="min-w-0">
      <Hidden name={name} value={value} form={form} input={box.input} />
      <Sheet
        title={label}
        hint="Tap one."
        trigger={
          <Trigger
            wrap icon={icon} label={label} id={id} aria-invalid={invalid || undefined} onPointerDown={() => setQuery("")}
            value={options.find((o) => o.value === value)?.label ?? placeholder ?? "—"}
          />
        }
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
                      onClick={() => { close(); box.pick(o.value); }}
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

type DateProps = ValueProps & {
  label: string;
  /** Colombo today, from the server: the month shown when no day is chosen. */
  today: string;
  max?: string;
  /** Offer "No date", for a field that may be left empty. */
  optional?: boolean;
};

/** Values are YYYY-MM-DD, or "" for no date. */
export function DateBox(props: DateProps) {
  return <DateInner key={boxKey(props)} {...props} />;
}

function DateInner(props: DateProps) {
  const { name, label, today, max, optional, form, id, invalid } = props;
  const { value, input, pick } = useBoxValue(props);
  return (
    <div className="min-w-0">
      <Hidden name={name} value={value} form={form} input={input} />
      <CalendarSheet
        value={value}
        start={today}
        max={max}
        title={label}
        hint="Tap a day."
        onPick={pick}
        onClear={optional ? () => pick("") : undefined}
        trigger={<Trigger wrap icon="date" label={label} id={id} aria-invalid={invalid || undefined} value={value ? friendlyDate(value) : optional ? "No date" : "Choose a day"} />}
      />
    </div>
  );
}

type MonthProps = ValueProps & { label: string; min?: string; max?: string };

/** Values are YYYY-MM. */
export function MonthBox(props: MonthProps) {
  return <MonthInner key={boxKey(props)} {...props} />;
}

function MonthInner(props: MonthProps) {
  const { name, label, min, max, form, id } = props;
  const { value, input, pick } = useBoxValue(props);
  const [year, month] = value.split("-").map(Number);
  const text = `${MONTH_LONG[month - 1]} ${year}`;
  return (
    <div className="min-w-0">
      <Hidden name={name} value={value} form={form} input={input} />
      <MonthSheet
        year={year}
        month={month}
        min={min}
        max={max}
        label={text}
        sub={label}
        hint="Tap a month."
        onPick={pick}
        trigger={<Trigger wrap icon="date" label={label} id={id} value={text} />}
      />
    </div>
  );
}

type TimeProps = ValueProps & {
  label: string;
  /** Where the clock opens while nothing is set (an end time starts from the start time). */
  openAt?: string;
};

/** "14:05" → "2:05 PM". */
export function clockText(value: string): string {
  const m = /^(\d{2}):(\d{2})/.exec(value);
  if (!m) return "Choose a time";
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** Values are HH:MM on the 24-hour clock, as a time input gives them. */
export function TimeBox(props: TimeProps) {
  return <TimeInner key={boxKey(props)} {...props} />;
}

function TimeInner(props: TimeProps) {
  const { name, label, form, id, invalid, openAt } = props;
  const { value, input, pick } = useBoxValue(props);
  // what is being set in the open sheet; nothing changes until "Set"
  const [draft, setDraft] = useState(8 * 60);
  const hour = Math.floor(draft / 60);
  const minute = draft % 60;
  const pm = hour >= 12;
  const at = (h: number, m: number) => setDraft(h * 60 + m);
  const open = () => {
    const m = /^(\d{2}):(\d{2})/.exec(value || openAt || "");
    setDraft(m ? Number(m[1]) * 60 + Number(m[2]) : 8 * 60);
  };
  const chip = (on: boolean) =>
    `grid h-11 place-items-center rounded-xl border-2 text-base font-bold tabular-nums ${on ? "border-[#6b2fb3] bg-[#6b2fb3] text-white" : "border-[#f1e8fb] bg-[#f1e8fb] text-[#4a1f7d]"}`;
  const two = (n: number) => String(n).padStart(2, "0");
  const draftText = `${two(hour)}:${two(minute)}`;
  return (
    <div className="min-w-0">
      <Hidden name={name} value={value} form={form} input={input} />
      <Sheet
        title={label}
        hint="Hour, then minutes, then Set."
        trigger={<Trigger wrap icon="time" label={label} id={id} aria-invalid={invalid || undefined} onClick={open} value={clockText(value)} />}
      >
        {(close) => (
          <>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2">
                <p className="text-2xl font-bold tabular-nums" aria-live="polite">{clockText(draftText)}</p>
                <button type="button" aria-pressed={!pm} className={`${chip(!pm)} px-4`} onClick={() => at(hour % 12, minute)}>AM</button>
                <button type="button" aria-pressed={pm} className={`${chip(pm)} px-4`} onClick={() => at((hour % 12) + 12, minute)}>PM</button>
              </div>
              <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Hour">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => (
                  <button key={h} type="button" aria-label={`${h} o'clock`} aria-pressed={(hour % 12 || 12) === h} className={chip((hour % 12 || 12) === h)} onClick={() => at((h % 12) + (pm ? 12 : 0), minute)}>{h}</button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Minutes">
                {[0, 15, 30, 45].map((m) => (
                  <button key={m} type="button" aria-label={`${m} minutes`} aria-pressed={minute === m} className={chip(minute === m)} onClick={() => at(hour, m)}>:{two(m)}</button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[-5, -1, 1, 5].map((d) => (
                  <button key={d} type="button" aria-label={`${d < 0 ? "Earlier" : "Later"} by ${Math.abs(d)} minute${Math.abs(d) > 1 ? "s" : ""}`} className={chip(false)} onClick={() => setDraft((t) => (t + d + 1440) % 1440)}>
                    {d > 0 ? `+${d}` : `−${-d}`}
                  </button>
                ))}
              </div>
            </div>
            <Button className="h-12 shrink-0 text-base" onClick={() => { close(); pick(draftText); }}>Set {clockText(draftText)}</Button>
          </>
        )}
      </Sheet>
    </div>
  );
}
