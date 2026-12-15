"use client";

import { useRef, useState } from "react";
import { Check, ChevronRight, Loader2, Search } from "lucide-react";

import type { CoursePick, SubjectPick } from "./actions";
import { BottomSheet } from "./bottom-sheet";
import { ClassIcon, Field, LINK_BUTTON, classTitle, type StreamPick } from "./parts";

type Step = "stream" | "subject" | "class" | "all";

/**
 * Choosing a class: Stream → Subject → Class, one tap each, the list moving on by itself. Grade is not a step (a student sits in
 * another grade's class to catch up), and "All classes" is the way out for a class outside the stream. Each step fetches only its own
 * list, so a terminal never downloads every course to show three of them.
 */
export function ClassSheet({ streams, loadSubjects, loadCourses, unavailable, onPick, onClose }: {
  streams: StreamPick[];
  loadSubjects: (streamId: number) => Promise<SubjectPick[]>;
  loadCourses: (input: { subjectId?: number; all?: boolean }) => Promise<CoursePick[]>;
  /** Why this class cannot be chosen, or null. */
  unavailable: (courseId: number) => string | null;
  onPick: (course: CoursePick) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>("stream");
  const [stream, setStream] = useState<StreamPick | null>(null);
  const [subject, setSubject] = useState<SubjectPick | null>(null);
  const [subjects, setSubjects] = useState<SubjectPick[]>([]);
  const [courses, setCourses] = useState<CoursePick[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // A slow answer for a list the person has already left must not replace the one on screen.
  const latest = useRef(0);

  async function load<T>(fetcher: () => Promise<T>, put: (value: T) => void) {
    const mine = ++latest.current;
    setBusy(true);
    setFailed(false);
    try {
      const value = await fetcher();
      if (mine === latest.current) put(value);
    } catch {
      if (mine === latest.current) setFailed(true);
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  }

  const pickStream = (next: StreamPick) => {
    setStream(next);
    setSubject(null);
    setSubjects([]);
    setStep("subject");
    void load(() => loadSubjects(next.id), setSubjects);
  };
  const pickSubject = (next: SubjectPick) => {
    setSubject(next);
    setCourses([]);
    setStep("class");
    void load(() => loadCourses({ subjectId: next.id }), setCourses);
  };
  const openAll = () => {
    setCourses([]);
    setQuery("");
    setStep("all");
    void load(() => loadCourses({ all: true }), setCourses);
  };

  const words = query.trim().toLowerCase();
  const shown = step === "all" && words ? courses.filter((c) => `${c.label} ${c.hint ?? ""}`.toLowerCase().includes(words)) : courses;
  const stepNumber = step === "stream" ? 1 : step === "subject" ? 2 : 3;

  return (
    <BottomSheet title={step === "all" ? "All classes" : "Choose class"} onClose={onClose} tall={step === "all"}>
      {step !== "all" && (
        <div className="mb-2 flex gap-1.5">
          {[stream?.label ?? "Stream", subject?.label ?? "Subject", "Class"].map((name, k) => (
            // A step already answered can be tapped to go back to it.
            <button key={k} type="button" onClick={() => setStep(k === 0 ? "stream" : "subject")} disabled={k + 1 >= stepNumber} className="min-h-9 min-w-0 flex-1 text-left">
              <span className={`block h-1 rounded-full ${k < stepNumber ? "bg-[#7c2fd6]" : "bg-[#e7e0f6]"}`} />
              <span className={`block truncate pt-1 text-xs ${k < stepNumber ? "text-[#43187f]" : "text-[#6b6485]"} ${k + 1 === stepNumber ? "font-bold" : ""}`}>{name}</span>
            </button>
          ))}
        </div>
      )}

      {step === "stream" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {streams.map((s) => (
              <button key={s.id} type="button" onClick={() => pickStream(s)} className={`min-h-12 rounded-xl px-2 text-[15px] font-bold break-words ${stream?.id === s.id ? "bg-[#7c2fd6] text-white" : "bg-[#f1eafd] text-[#43187f]"}`}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="pt-1 text-center">
            <button type="button" onClick={openAll} className={LINK_BUTTON}>
              <Search className="size-4" aria-hidden />
              All classes (outside the stream)
            </button>
          </div>
        </>
      )}

      {step === "subject" && subjects.map((s) => (
        <Row key={s.id} icon={s.icon} name={s.label} onClick={() => pickSubject(s)} />
      ))}

      {step === "all" && <Field icon={Search} label="Find a class or teacher" value={query} onChange={setQuery} className="pb-2" />}

      {(step === "class" || step === "all") && shown.map((c) => {
        const why = unavailable(c.id);
        return <Row key={c.id} icon={c.icon} name={classTitle(c.label, c.hint)} hint={why ?? c.hint} off={why !== null} onClick={() => onPick(c)} />;
      })}

      {busy && <Loader2 className="mx-auto my-6 size-6 animate-spin text-[#7c2fd6]" aria-label="Loading" />}
      {failed && (
        <p role="alert" className="py-4 text-center text-sm text-[#b42318]">
          Couldn&apos;t load the list. Check the connection, then close this and try again.
        </p>
      )}
      {!busy && !failed && step === "subject" && subjects.length === 0 && <Empty>No subjects on this stream.</Empty>}
      {!busy && !failed && (step === "class" || step === "all") && shown.length === 0 && <Empty>No classes found.</Empty>}
    </BottomSheet>
  );
}

function Row({ icon, name, hint, off = false, onClick }: { icon?: string | null; name: string; hint?: string; off?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={off} className="mb-1.5 flex min-h-14 w-full items-center gap-3 rounded-xl border border-[#e7e0f6] p-2 text-left disabled:opacity-45">
      <ClassIcon icon={icon} />
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block text-[15px] font-semibold break-words">{name}</span>
        {hint && <span className="block text-[13px] break-words text-[#6b6485]">{hint}</span>}
      </span>
      {off ? <Check className="size-5 shrink-0 text-[#7c2fd6]" aria-hidden /> : <ChevronRight className="size-5 shrink-0 text-[#b4aec6]" aria-hidden />}
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-[#6b6485]">{children}</p>;
}
