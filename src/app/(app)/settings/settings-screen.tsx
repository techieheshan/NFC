"use client";

import { useActionState } from "react";
import { Check, ChevronDown, Loader2, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/cents";
import { zeroFeeWarning } from "@/lib/fee-warning";
import type { SettingSpec } from "@/lib/settings";

import { saveSetting, setToggle, type ActionState } from "./actions";

const EMPTY: ActionState = { ok: false };

type Row = SettingSpec & { value: string };

/**
 * The settings in four folded groups, so the screen is a few short lines until one is opened. Each value and each switch is its
 * own small form, so saving one cannot disturb another and a refusal stays on the field it belongs to.
 */
export function SettingsScreen({ rows, open }: { rows: Row[]; open?: string }) {
  const quick = rows.filter((r) => r.key.startsWith("quick_login"));
  const payslip = rows.filter((r) => r.group === "payslip");
  const other = rows.filter((r) => !r.group && !r.key.startsWith("quick_login"));
  const values = other.filter((r) => r.kind !== "toggle");
  const features = other.filter((r) => r.kind === "toggle");

  const money = (key: string) => formatMoney(rows.find((r) => r.key === key)?.value ?? "0");
  const isOn = (key: string) => (rows.find((r) => r.key === key)?.value === "on" ? "on" : "off");
  const hidden = payslip.filter((r) => r.value !== "on").length;

  const feeWarnings = values.map((r) => zeroFeeWarning(r.key, r.value)).filter((w): w is string => w !== null);

  return (
    <div className="space-y-2">
      <Group id="fees" title="Fees and prices" now={`Admission ${money("admission_fee")} · Smart card ${money("smart_card_fee")}`} open={open} warnings={feeWarnings}>
        <p className="text-muted-foreground px-3 py-2 text-xs">A change applies from now on. Receipts already taken keep their amounts.</p>
        <ul className="divide-y">
          {values.map((row) => (
            <ValueRow key={row.key} row={row} />
          ))}
        </ul>
      </Group>

      <Group id="screens" title="Counter and teachers" now={`Voice ${isOn("voice_confirmations")} · Phone numbers ${isOn("roster_show_phone")}`} open={open}>
        <ul className="divide-y">
          {features.map((row) => (
            <SwitchRow key={row.key} row={row} />
          ))}
        </ul>
      </Group>

      <Group id="quick-login" title="Staff quick login" now={isOn("quick_login_enabled") === "on" ? "On" : "Off"} open={open}>
        <ul className="divide-y">
          {quick.map((row) => (row.kind === "toggle" ? <SwitchRow key={row.key} row={row} /> : <ValueRow key={row.key} row={row} />))}
        </ul>
      </Group>

      <Group id="payslip" title="Payslip: what to show" now={hidden === 0 ? "Everything shown" : `${hidden} hidden`} open={open}>
        <p className="text-muted-foreground px-3 py-2 text-xs">
          For the printed payslip, its PDF and the teacher&apos;s own screen. Admin and staff screens always show everything. No amount changes.
        </p>
        <ul className="divide-y">
          {payslip.map((row) => (
            <SwitchRow key={row.key} row={row} />
          ))}
        </ul>
      </Group>
    </div>
  );
}

/** One folded group: its name and what is set now, in two short lines. */
function Group({ id, title, now, open, warnings = [], children }: { id: string; title: string; now: string; open?: string; warnings?: string[]; children: React.ReactNode }) {
  return (
    <details id={id} open={open === id} className="group scroll-mt-20 rounded-xl border">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          <span className="text-muted-foreground block text-xs">{now}</span>
          {warnings.map((w) => (
            <FeeWarning key={w}>{w}</FeeWarning>
          ))}
        </span>
        <ChevronDown className="text-muted-foreground size-4 shrink-0 group-open:[transform:rotate(180deg)]" aria-hidden />
      </summary>
      <div className="border-t">{children}</div>
    </details>
  );
}

function ValueRow({ row }: { row: Row }) {
  const [state, formAction, pending] = useActionState(saveSetting, EMPTY);
  // React 19 resets the form once the action resolves; on a rejected value the
  // echoed input is what keeps the admin's typing on screen.
  const shown = state.values?.[row.key] ?? row.value;
  const warning = zeroFeeWarning(row.key, row.value);

  return (
    <li className="px-3 py-3">
      <form action={formAction} className="space-y-1.5">
        <input type="hidden" name="key" value={row.key} />
        <label htmlFor={`s-${row.key}`} className="block text-sm font-medium">
          {row.label}
        </label>
        <div className="flex gap-2">
          <Input
            id={`s-${row.key}`}
            name="value"
            defaultValue={shown}
            inputMode={row.kind === "money" ? "decimal" : row.kind === "integer" ? "numeric" : "text"}
            autoComplete="off"
            className="h-11 min-w-0 flex-1"
          />
          <Button type="submit" variant="secondary" className="min-h-11" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : "Save"}
          </Button>
        </div>
        {warning && <FeeWarning>{warning}</FeeWarning>}
        <p className="text-muted-foreground text-xs">{row.help}</p>
      </form>
      {state.error && (
        <p role="alert" className="text-destructive mt-2 text-sm">
          {state.error}
        </p>
      )}
      {state.ok && state.savedKey === row.key && (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-emerald-700">
          <Check className="size-3.5" aria-hidden />
          Saved.
        </p>
      )}
    </li>
  );
}

function FeeWarning({ children }: { children: React.ReactNode }) {
  return (
    <span className="mt-1 flex items-start gap-1.5 text-xs font-medium text-amber-700">
      <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
      {children}
    </span>
  );
}

/** One line, one switch: a long list of show/hide choices without a button and a badge on every row. */
function SwitchRow({ row }: { row: Row }) {
  const [state, formAction, pending] = useActionState(setToggle, EMPTY);
  const on = row.value === "on";

  return (
    <li>
      <form action={formAction}>
        <input type="hidden" name="key" value={row.key} />
        <input type="hidden" name="on" value={on ? "off" : "on"} />
        <button type="submit" role="switch" aria-checked={on} disabled={pending} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-60">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{row.label}</span>
            {row.help && <span className="text-muted-foreground block text-xs">{row.help}</span>}
          </span>
          {/* The knob moves by justify, not by a translate: the terminals' Chrome 102 ignores that property. */}
          <span aria-hidden className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 ${on ? "bg-primary justify-end" : "bg-neutral-300 justify-start"}`}>
            <span className="size-6 rounded-full bg-white shadow" />
          </span>
        </button>
      </form>
      {state.error && (
        <p role="alert" className="text-destructive px-3 pb-2 text-sm">
          {state.error}
        </p>
      )}
    </li>
  );
}
