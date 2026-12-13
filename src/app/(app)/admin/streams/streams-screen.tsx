"use client";

import { useActionState, useState } from "react";
import { Check, Loader2, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { accentColor, type DayColor } from "@/lib/day-colors";
import { SubjectIcon } from "@/lib/subject-icons";

import { setStreamSubjects, type ActionState } from "./actions";

const EMPTY: ActionState = { ok: false };

export type StreamRow = {
  id: number;
  label: string;
  active: boolean;
  subjects: { id: number; label: string }[];
};

type Subject = { id: number; label: string; icon: string | null };

/**
 * Which subjects each stream offers.
 *
 * One fold per stream, showing what it offers while closed. One form per stream so saving one cannot disturb another. Subjects are
 * big on/off tiles rather than a multi-select: on the terminal a native multi-select is unusable, and staff are reading down a list
 * deciding "yes / no" for each name.
 */
export function StreamsScreen({ streams, subjects }: { streams: StreamRow[]; subjects: Subject[] }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Streams &amp; subjects</h1>
        <p className="hidden sm:block text-muted-foreground mt-1 text-sm">
          Which subjects each stream offers. Registration uses this to narrow what staff pick from. Turning one off here only removes
          the link, never the subject.
        </p>
      </div>

      {subjects.length === 0 && (
        <p className="text-muted-foreground rounded-xl border p-4 text-sm">No subjects yet — add them in Setup → Subjects first.</p>
      )}

      <div className="space-y-3">
        {streams.map((s) => (
          <StreamCard key={s.id} stream={s} subjects={subjects} open={streams.length === 1} />
        ))}
      </div>

      {streams.length === 0 && <p className="text-muted-foreground rounded-xl border p-4 text-sm">No streams yet.</p>}
    </div>
  );
}

function StreamCard({ stream, subjects, open }: { stream: StreamRow; subjects: Subject[]; open: boolean }) {
  const [state, action, pending] = useActionState(setStreamSubjects, EMPTY);
  const [picked, setPicked] = useState<Set<number>>(() => new Set(stream.subjects.map((x) => x.id)));

  const col = accentColor(stream.id);
  // Only the subjects on this screen are submitted, so only they decide whether anything has changed.
  const chosen = subjects.filter((s) => picked.has(s.id));
  const saved = new Set(stream.subjects.map((x) => x.id));
  const dirty = subjects.some((s) => picked.has(s.id) !== saved.has(s.id));

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <details open={open} className={`overflow-hidden rounded-2xl border-2 ${stream.active ? "bg-white" : "bg-muted"}`} style={{ borderColor: col.edge }}>
      <summary className="cursor-pointer px-3 py-3" style={{ backgroundColor: col.tint, color: col.ink }}>
        <span className="inline-flex w-[calc(100%-1.25rem)] items-center gap-2 align-middle">
          <span className="min-w-0 flex-1 text-base font-bold break-words">
            {stream.label}
            {!stream.active && <span className="text-sm font-medium"> (inactive)</span>}
          </span>
          {dirty && <span className="shrink-0 rounded-full bg-[#FFE9CF] px-2.5 py-0.5 text-xs font-semibold text-[#6B3200]">Not saved</span>}
          <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-sm font-semibold">
            {chosen.length} {chosen.length === 1 ? "subject" : "subjects"}
          </span>
        </span>
        <span className="mt-1 block text-sm break-words">{chosen.length ? chosen.map((s) => s.label).join(" · ") : "Nothing chosen yet"}</span>
      </summary>

      <form action={action} className="space-y-3 p-3">
        <input type="hidden" name="streamId" value={stream.id} />
        {/* The submitted list comes from state, so React's post-save form reset cannot put old ticks back. */}
        {chosen.map((s) => (
          <input key={s.id} type="hidden" name="subjectId" value={s.id} />
        ))}

        <div className="grid grid-cols-2 gap-2">
          {subjects.map((sub) => (
            <SubjectTile key={sub.id} subject={sub} on={picked.has(sub.id)} color={col} onToggle={() => toggle(sub.id)} />
          ))}
        </div>

        {state.error && !pending && (
          <p role="alert" className="text-destructive text-sm font-medium">
            {state.error}
          </p>
        )}
        <Button type="submit" disabled={pending || !dirty} className="h-12 w-full gap-1.5 text-base">
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {pending ? "Saving…" : dirty ? "Save changes" : state.ok ? "Saved" : "No changes"}
        </Button>
      </form>
    </details>
  );
}

function SubjectTile({ subject, on, color, onToggle }: { subject: Subject; on: boolean; color: DayColor; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className="focus-visible:ring-ring flex min-h-20 flex-col items-start justify-between gap-1.5 rounded-xl border-2 p-2.5 text-left focus-visible:ring-2 focus-visible:outline-none"
      style={on ? { backgroundColor: color.solid, borderColor: color.solid, color: "#ffffff" } : { backgroundColor: "#ffffff", borderColor: "#e4e1ea" }}
    >
      <span className="flex w-full items-center justify-between">
        <SubjectIcon icon={subject.icon} className="size-6 shrink-0" />
        {on ? <Check className="size-5 shrink-0" aria-hidden /> : <Plus className="text-muted-foreground size-5 shrink-0" aria-hidden />}
      </span>
      <span className="text-sm leading-tight font-semibold break-words">{subject.label}</span>
    </button>
  );
}
