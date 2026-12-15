"use client";

import { ArrowLeft, type LucideIcon } from "lucide-react";

import { SubjectIcon } from "@/lib/subject-icons";

export type StreamPick = { id: number; label: string };
export type FeeTierOption = { id: number; label: string; multiplier: string };

/**
 * The shared pieces of the registration screens. Gradients are written out as plain `linear-gradient(...)` values: Tailwind's own
 * gradient utilities interpolate "in oklab", which the Chrome 102 terminal does not understand and would draw as nothing.
 */
export const BAND_BG = "bg-[#6a24b8] bg-[linear-gradient(135deg,#43187f,#7c2fd6_60%,#a056ee)]";
export const BUTTON_BG = "bg-[#7c2fd6] bg-[linear-gradient(90deg,#7c2fd6,#9a4ae8)]";
export const PRIMARY_BUTTON = `flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold text-white disabled:opacity-50 ${BUTTON_BG}`;
export const SOFT_BUTTON = "flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#f1eafd] text-base font-bold text-[#43187f] disabled:opacity-50";
export const CARD_BOX = "rounded-2xl border border-[#e7e0f6] bg-white p-2 shadow-[0_2px_10px_rgba(70,30,140,0.07)]";
export const LINK_BUTTON = "inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-semibold text-[#7c2fd6]";

/** The full-width page under the app header: purple band on top, pale page below. Its children overlap the band. */
export function Screen({ title, onBack, backLabel = "Back", band, children }: { title: string; onBack: () => void; backLabel?: string; band?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="-mx-4 -mt-3 -mb-6 min-h-[calc(100vh-4rem)] bg-[#f7f4fd] sm:-mt-6 lg:-mx-8 lg:-mt-8 lg:-mb-8">
      <div className={`px-3 pt-2 pb-9 text-white ${BAND_BG}`}>
        <div className="mx-auto max-w-lg">
          <div className="flex min-h-11 items-center gap-1">
            <button type="button" onClick={onBack} aria-label={backLabel} className="-ml-2 grid size-11 place-items-center">
              <ArrowLeft className="size-6" aria-hidden />
            </button>
            <h1 className="text-xl font-bold">{title}</h1>
          </div>
          {band}
        </div>
      </div>
      <div className="relative -mt-7 px-2.5 pb-28">
        <div className="mx-auto flex max-w-lg flex-col gap-2">{children}</div>
      </div>
    </div>
  );
}

/** The bar that stays at the bottom of the phone (right of the sidebar on a desktop). */
export function PinnedBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed right-0 bottom-0 left-0 z-20 border-t border-[#e7e0f6] bg-white px-3 py-2 lg:left-64">
      <div className="mx-auto max-w-lg">{children}</div>
    </div>
  );
}

export function Field({ icon: Icon, label, value, onChange, error, inputMode, className = "" }: {
  icon: LucideIcon;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  inputMode?: "tel" | "text";
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label className={`flex h-[52px] items-center gap-2.5 rounded-xl border-[1.5px] px-3 focus-within:border-[#7c2fd6] ${error ? "border-[#b42318] bg-[#fdeceb]" : value ? "border-[#c9b5ee] bg-white" : "border-[#e7e0f6] bg-white"}`}>
        <Icon className={`size-[18px] shrink-0 ${error ? "text-[#b42318]" : "text-[#7c2fd6]"}`} aria-hidden />
        <span className="min-w-0 flex-1 leading-tight">
          <span className={`block text-[11px] ${error ? "text-[#b42318]" : "text-[#6b6485]"}`}>{label}</span>
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            inputMode={inputMode}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            placeholder="Type here"
            className="block w-full scroll-mb-24 bg-transparent text-base outline-none placeholder:text-[#b4aec6]"
          />
        </span>
      </label>
      {error && (
        <p role="alert" className="px-1 pt-1 text-xs text-[#b42318]">
          {error}
        </p>
      )}
    </div>
  );
}

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0] ?? "").join("").toUpperCase();
}

export function Face({ name, photo, className = "size-[52px] text-lg" }: { name: string; photo: string | null; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#7c2fd6] bg-[linear-gradient(135deg,#b98af5,#7c2fd6)] font-extrabold text-white ${className}`}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt={name} className="size-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

/** A course with no typed name is composed as "… Theory (Teacher)"; the teacher has a line of their own here, so it is not said twice. */
export function classTitle(label: string, teacher: string | undefined): string {
  const suffix = ` (${teacher})`;
  return teacher && label.endsWith(suffix) ? label.slice(0, -suffix.length) : label;
}

const TINTS: Record<string, [string, string]> = {
  physics: ["#e9e4ff", "#4f35c9"],
  chemistry: ["#fbe6f6", "#a5218c"],
  biology: ["#e2f3ec", "#127a58"],
  computer: ["#e2eefe", "#1d5fbf"],
  code: ["#e2eefe", "#1d5fbf"],
  maths: ["#fff0dc", "#99600a"],
  sigma: ["#fff0dc", "#99600a"],
};

export function ClassIcon({ icon, className = "size-10" }: { icon: string | null | undefined; className?: string }) {
  const [background, color] = TINTS[icon ?? ""] ?? ["#f1eafd", "#5b23a8"];
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${className}`} style={{ background, color }}>
      <SubjectIcon icon={icon} className="size-[55%]" />
    </span>
  );
}

/** Full / Half / … as one small segmented control. The tiers are the institute's own rows, so there may be any number. */
export function TierSwitch({ tiers, value, onChange, label }: { tiers: FeeTierOption[]; value: string; onChange: (id: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-[3px] rounded-[11px] bg-[#f1eafd] p-[3px]">
      {tiers.map((t) => {
        const on = String(t.id) === value;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(String(t.id))}
            className={`h-9 min-w-[56px] flex-1 rounded-lg px-2 text-[13px] font-semibold ${on ? "bg-[#7c2fd6] text-white" : "text-[#43187f]"}`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
