"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FileText, GraduationCap, Handshake, Split, Users, X, type LucideIcon } from "lucide-react";

import { DateBox, MonthBox } from "@/components/form-boxes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Picker } from "@/components/ui/picker";
import { amountErrorText, formatCents, parseTypedAmount } from "@/lib/cents";
import { friendlyDate } from "@/lib/friendly-date";
import { buildLines, CONSENT_MAX, MONTHS_AHEAD, TITLE_MAX, parsePersonKey } from "@/lib/salary-adjustments";

import { createSalaryAdjustment, type PersonOption, type SourceOption } from "../actions";
import { ChoosePeople } from "./choose-people";

const cents = (t: string) => {
  const p = parseTypedAmount(t);
  return p.ok ? p.cents : null;
};

/** One coloured part of the form. The colour always comes with an icon and a word; teachers green and staff blue, as on User Roles. */
const TONES = {
  purple: { edge: "border-[#c4a1f0]", head: "bg-[#f1e7fd] text-[#5b21a6]" },
  amber: { edge: "border-[#f3c77a]", head: "bg-[#fdf0d5] text-[#854d0e]" },
  green: { edge: "border-[#8fd3a8]", head: "bg-[#def7e6] text-[#166534]" },
  blue: { edge: "border-[#8ecae6]", head: "bg-[#e0f2fe] text-[#075985]" },
  rose: { edge: "border-[#f2a8bd]", head: "bg-[#fde7ee] text-[#9d174d]" },
};

function Part({ title, note, Icon, tone, children }: { title: string; note?: string; Icon: LucideIcon; tone: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={`overflow-hidden rounded-xl border-2 ${TONES[tone].edge}`}>
      <h2 className={`flex items-center gap-2 px-3 py-2.5 text-sm font-semibold ${TONES[tone].head}`}>
        <Icon className="size-4 shrink-0" aria-hidden />
        {title}
        {note && <span className="ml-auto font-medium">{note}</span>}
      </h2>
      <div className="space-y-4 p-3">{children}</div>
    </section>
  );
}

const choice = (on: boolean) =>
  `flex min-h-11 cursor-pointer items-center justify-center rounded-md border-2 px-3 text-center text-sm font-medium ${on ? "border-primary bg-primary text-primary-foreground" : ""}`;

/**
 * Everything computed here is DISPLAY (the live "Xenon pays" figure): the server reads the total from the expense or income itself and
 * recomputes every amount in cents. The pickers and fields are controlled, so a refusal never wipes what was typed (AGENTS 14).
 */
export function AdjustmentForm({ expenses, incomes, people, today }: { expenses: SourceOption[]; incomes: SourceOption[]; people: PersonOption[]; today: string }) {
  const [kind, setKind] = useState<"SHARED_EXPENSE" | "BONUS">("SHARED_EXPENSE");
  const [sourceId, setSourceId] = useState("");
  const [title, setTitle] = useState("");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [mode, setMode] = useState<"EQUAL" | "CUSTOM">("EQUAL");
  const [shared, setShared] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({}); // key -> custom amount text ("" when equal)
  const [consentNote, setConsentNote] = useState("");
  const [consentOn, setConsentOn] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const sources = kind === "SHARED_EXPENSE" ? expenses : incomes;
  const source = sources.find((s) => String(s.id) === sourceId);
  const totalCents = source ? (cents(source.total) ?? 0) : 0;
  const keys = Object.keys(picked);

  const preview = (() => {
    if (!source || keys.length === 0) return null;
    const list = keys.flatMap((k) => { const person = parsePersonKey(k); return person ? [{ person, cents: mode === "CUSTOM" ? cents(picked[k]) : null }] : []; });
    if (mode === "CUSTOM" && list.some((l) => l.cents === null)) return null;
    const sharedCents = cents(shared);
    if (mode === "EQUAL" && sharedCents === null) return null;
    const r = buildLines(totalCents, { splitMode: mode, sharedCents: sharedCents, people: list });
    return r.ok ? r : null;
  })();

  const remove = (key: string) => setPicked((p) => { const n = { ...p }; delete n[key]; return n; });
  /** The pop-up's answer for one group: unticked names go, new ones join, and amounts already typed stay. */
  const choose = (group: PersonOption[], next: string[]) =>
    setPicked((p) => {
      const n = { ...p };
      for (const x of group) if (!next.includes(x.key)) delete n[x.key];
      for (const key of next) n[key] ??= "";
      return n;
    });

  const send = () => {
    setError(null);
    start(async () => {
      const r = await createSalaryAdjustment({
        kind, sourceId, title, month, splitMode: mode, shared: mode === "EQUAL" ? shared : undefined,
        people: keys.map((k) => ({ key: k, amount: mode === "CUSTOM" ? picked[k] : undefined })),
        consentNote, consentOn,
      });
      if (r.ok) router.push(`/salary-adjustments/${r.id}/notice`);
      else setError(r.error);
    });
  };

  const sharedBad = mode === "EQUAL" && shared !== "" && !parseTypedAmount(shared).ok;
  const maxMonth = (() => { const [y, m] = today.split("-").map(Number); const i = y * 12 + (m - 1) + MONTHS_AHEAD; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`; })();

  return (
    <div className="space-y-4 pb-24">
      <Part title="What is it?" Icon={FileText} tone="purple">
      <fieldset>
        <legend className="sr-only">What is it?</legend>
        <div className="grid grid-cols-2 gap-2">
          {([["SHARED_EXPENSE", "Share an expense"], ["BONUS", "Bonus from an income"]] as const).map(([k, label]) => (
            <label key={k} className={choice(kind === k)}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); setSourceId(""); }} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label>{kind === "SHARED_EXPENSE" ? "The expense" : "The income"}</Label>
        <Picker name="sourceId" value={sourceId} onChange={setSourceId} title={kind === "SHARED_EXPENSE" ? "Expense" : "Income"} placeholder="Pick one…"
          options={sources.map((s) => ({ value: String(s.id), label: s.label, hint: `${friendlyDate(s.date)} · ${formatCents(cents(s.total) ?? 0)}${s.taken ? " · already shared" : ""}`, disabled: s.taken }))} />
        {source && <p className="text-sm">Total: <span className="font-semibold tabular-nums">{formatCents(totalCents)}</span></p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="title">Title (printed on the payslip)</Label>
        <Input id="title" value={title} maxLength={TITLE_MAX} autoComplete="off" className="h-11" onChange={(e) => setTitle(e.target.value)} />
      </div>

      <MonthBox id="month" label="Payroll month (this month or later)" value={month} onChange={setMonth} min={today.slice(0, 7)} max={maxMonth} />

      </Part>

      <Part title="How to split" Icon={Split} tone="amber">
      <fieldset className="space-y-3">
        <legend className="sr-only">Split</legend>
        <div className="grid grid-cols-2 gap-2">
          {([["EQUAL", "Equal"], ["CUSTOM", "Custom amounts"]] as const).map(([k, label]) => (
            <label key={k} className={choice(mode === k)}>
              <input type="radio" name="mode" value={k} checked={mode === k} onChange={() => setMode(k)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
        {mode === "EQUAL" && (
          <div className="space-y-1">
            <Label htmlFor="shared">Amount to share among the people picked</Label>
            <Input id="shared" value={shared} inputMode="decimal" autoComplete="off" className="h-11" aria-invalid={sharedBad} onChange={(e) => setShared(e.target.value)} />
            {sharedBad && (() => { const p = parseTypedAmount(shared); return !p.ok ? <p role="alert" className="text-destructive text-sm">{amountErrorText(p.reason)}</p> : null; })()}
          </div>
        )}
      </fieldset>

      </Part>

      {([["teacher", "Teachers", GraduationCap, "green"], ["staff", "Staff", Users, "blue"]] as const).map(([group, title, Icon, tone]) => {
        const listed = people.filter((p) => p.kind === group);
        if (listed.length === 0) return null;
        const chosen = listed.filter((p) => p.key in picked);
        return (
          <Part key={group} title={title} note={chosen.length > 0 ? `${chosen.length} picked` : undefined} Icon={Icon} tone={tone}>
            {chosen.length > 0 && (
              <ul className="-mt-2 divide-y">
                {chosen.map((p) => {
                  const line = preview?.lines.find((l) => `${l.person.kind === "teacher" ? "t" : "s"}${l.person.id}` === p.key);
                  return (
                    <li key={p.key} className="space-y-2 py-2">
                      <div className="flex min-h-11 items-center gap-3">
                        <span className="min-w-0 flex-1 font-semibold break-words">{p.name}</span>
                        {mode === "EQUAL" && line && <span className="font-semibold tabular-nums">{formatCents(line.cents)}</span>}
                        <Button type="button" variant="ghost" className="size-11 shrink-0 p-0" aria-label={`Remove ${p.name}`} onClick={() => remove(p.key)}>
                          <X className="size-5" aria-hidden />
                        </Button>
                      </div>
                      {mode === "CUSTOM" && (
                        <Input aria-label={`Amount for ${p.name}`} value={picked[p.key]} inputMode="decimal" autoComplete="off" placeholder="Amount" className="h-11" onChange={(e) => setPicked((x) => ({ ...x, [p.key]: e.target.value }))} />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <ChoosePeople group={title.toLowerCase()} people={listed} chosen={chosen.map((p) => p.key)} onDone={(next) => choose(listed, next)} />
          </Part>
        );
      })}

      {source && (
        <div className="bg-secondary rounded-lg px-3 py-3 text-sm" aria-live="polite">
          <div className="flex justify-between"><span>{kind === "SHARED_EXPENSE" ? "Picked people pay" : "Picked people get"}</span><span className="tabular-nums">{preview ? formatCents(preview.sharedCents) : "—"}</span></div>
          <div className="flex justify-between text-base font-semibold"><span>Xenon {kind === "SHARED_EXPENSE" ? "pays" : "keeps"}</span><span className="tabular-nums">{preview ? formatCents(preview.instituteCents) : "—"}</span></div>
        </div>
      )}

      <Part title="Agreement" Icon={Handshake} tone="rose">
      <div className="space-y-2">
        <Label htmlFor="consent">Who agreed, and how (required)</Label>
        <Input id="consent" value={consentNote} maxLength={CONSENT_MAX} autoComplete="off" placeholder="e.g. Both teachers agreed in the staff meeting" className="h-11" onChange={(e) => setConsentNote(e.target.value)} />
        <DateBox id="consent-on" label="Date they agreed" value={consentOn} onChange={setConsentOn} today={today} max={today} />
      </div>
      </Part>

      {error && <p role="alert" className="text-destructive rounded-md border border-red-300 bg-red-50 p-3 text-sm">{error}</p>}

      <div className="bg-background fixed inset-x-0 bottom-0 z-30 border-t px-4 py-3 lg:left-64">
        <div className="mx-auto flex max-w-xl gap-3">
          <Button asChild variant="outline" className="h-12 flex-1"><Link href="/salary-adjustments">Cancel</Link></Button>
          <Button type="button" className="h-12 flex-1 text-base" disabled={pending || !source || keys.length === 0} onClick={send}>{pending ? "Saving…" : "Save adjustment"}</Button>
        </div>
      </div>
    </div>
  );
}
