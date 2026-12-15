"use client";

import { startTransition, useActionState, useCallback, useEffect, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { AlertTriangle, Camera, Check, Loader2, Nfc, Phone, Plus, GraduationCap, IdCard, MapPin, User, X } from "lucide-react";

import { useNfcScan } from "@/components/scan/use-nfc-scan";
import { formatCardUid, normalizeCardUid } from "@/lib/card-uid";

import type { ActionState, CoursePick, Identifier, SubjectPick } from "./actions";
import { CardSheet } from "./card-sheet";
import { ClassSheet } from "./class-sheet";
import { CARD_BOX, ClassIcon, Face, Field, LINK_BUTTON, PRIMARY_BUTTON, PinnedBar, Screen, TierSwitch, classTitle, type FeeTierOption, type StreamPick } from "./parts";
import { PhotoSheet, type Photo } from "./photo";
import type { SavedSummary } from "./saved-screen";

const EMPTY: ActionState = { ok: false };

type Picked = { course: CoursePick; tierId: string };

export function NewStudentForm({ captured, streams, courseCount, loadSubjects, loadCourses, feeTiers, action, onSaved, onBack }: {
  captured: Identifier;
  streams: StreamPick[];
  /** Only to say "no courses exist yet" — the lists load per step. */
  courseCount: number;
  loadSubjects: (streamId: number) => Promise<SubjectPick[]>;
  loadCourses: (input: { subjectId?: number; all?: boolean }) => Promise<CoursePick[]>;
  feeTiers: FeeTierOption[];
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  onSaved: (summary: SavedSummary) => void;
  onBack: () => void;
}) {
  const [state, dispatch, pending] = useActionState(async (prev: ActionState, form: FormData): Promise<ActionState> => {
    try {
      return await action(prev, form);
    } catch (thrown) {
      unstable_rethrow(thrown);
      // No answer (connection) or the photo could not be stored: say so and keep everything typed, rather than an error page.
      return { ok: false, error: `The student wasn't saved. Check the connection and try again${form.has("photo") ? ", or save without the photo" : ""}.` };
    }
  }, EMPTY);
  // Everything typed lives here and is sent from here, so a refused save cannot clear a box, a class or the photo (AGENTS.md rule 14).
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [school, setSchool] = useState("");
  const [nic, setNic] = useState("");
  const [address, setAddress] = useState("");
  const [number, setNumber] = useState(captured.cardNumber ?? "");
  const [uid, setUid] = useState(captured.cardUid ?? "");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [classes, setClasses] = useState<Picked[]>([]);
  const [more, setMore] = useState(false);
  const [sheet, setSheet] = useState<"photo" | "card" | "class" | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  /** The refusal the person has already started to fix. */
  const [dismissed, setDismissed] = useState<ActionState>(EMPTY);

  const chip = useNfcScan((value) => setUid(normalizeCardUid(value)));
  const error = missing ?? (state !== dismissed ? (state.error ?? null) : null);
  const touched = () => {
    setMissing(null);
    setDismissed(state);
  };
  const typed = (put: (value: string) => void) => (value: string) => {
    put(value);
    touched();
  };
  const fieldError = (word: string) => (error?.startsWith(word) ? error : null);
  const classError = error?.startsWith("Enrol") ? error : null;
  const banner = error && !fieldError("Name") && !fieldError("Phone") && !fieldError("School") && !classError ? error : null;
  const bringIntoView = useCallback((el: HTMLElement | null) => el?.scrollIntoView({ block: "center" }), []);

  useEffect(() => {
    if (!state.ok) return;
    onSaved({
      studentId: state.studentId,
      name: name.trim(),
      cardNumber: number.trim(),
      cardUid: uid.trim(),
      photo: photo?.preview ?? null,
      classes: classes.map((c) => ({
        title: classTitle(c.course.label, c.course.hint),
        teacher: c.course.hint ?? "",
        icon: c.course.icon ?? null,
        fee: feeTiers.find((t) => String(t.id) === c.tierId)?.label ?? "",
      })),
    });
    // Once per successful save: what was typed cannot change after it, and the form is replaced at once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function save() {
    if (pending) return;
    // The same words the server uses, shown at once; the server checks everything again.
    const problem = !name.trim() ? "Name is required."
      : !phone.trim() ? "Phone is required."
      : !school.trim() ? "School is required."
      : !number.trim() && !uid.trim() ? "A student needs a card UID or a card number (at least one)."
      : classes.length === 0 ? "Enrol the student in at least one course."
      : null;
    setMissing(problem);
    setDismissed(state);
    if (problem) return;

    const form = new FormData();
    for (const [key, value] of Object.entries({ name, phone, school, nic, address, cardNumber: number, cardUid: uid })) form.set(key, value);
    for (const c of classes) {
      form.append("courseId", String(c.course.id));
      form.append("feeTierId", c.tierId);
    }
    if (photo) form.set("photo", photo.file);
    startTransition(() => dispatch(form));
  }

  const card = number ? <>Card <span className="font-mono">{number}</span></> : uid ? <>Chip <span className="font-mono">{formatCardUid(uid)}</span></> : "No card yet";
  const close = () => {
    chip.stop();
    setSheet(null);
  };

  return (
    <Screen
      title="New student"
      onBack={onBack}
      band={
        <div className="mt-1 flex min-h-11 items-center gap-2 rounded-xl bg-white/15 pr-1.5 text-sm">
          <button type="button" onClick={() => { touched(); setSheet("card"); }} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 pl-3 text-left">
            <Check className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{card}</span>
          </button>
          {uid ? (
            <span className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-[13px] font-semibold text-[#147a45]">
              <Check className="size-4" aria-hidden />
              Chip read
            </span>
          ) : (
            chip.support === "supported" && (
              <button type="button" onClick={() => (chip.scanning ? chip.stop() : void chip.start())} className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[13px] font-semibold text-[#43187f]">
                {chip.scanning ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Nfc className="size-4" aria-hidden />}
                {chip.scanning ? "Tap now" : "Tap chip"}
              </button>
            )
          )}
        </div>
      }
    >
      {banner && (
        <p ref={bringIntoView} role="alert" className="flex items-center gap-2 rounded-xl border border-[#f3c0bb] bg-[#fdeceb] px-3 py-2 text-[13px] text-[#b42318]">
          <AlertTriangle className="size-[18px] shrink-0" aria-hidden />
          {banner}
        </p>
      )}
      {chip.error && sheet !== "card" && (
        <p role="alert" className="rounded-xl bg-[#fdeceb] px-3 py-2 text-[13px] text-[#b42318]">
          {chip.error}
        </p>
      )}

      <div className={`${CARD_BOX} space-y-1.5`}>
        <div className="flex items-start gap-2">
          <button type="button" onClick={() => setSheet("photo")} aria-label={photo ? "Change photo" : "Add photo"} className="shrink-0">
            {photo ? (
              <Face name={name} photo={photo.preview} />
            ) : (
              <span className="flex size-[52px] flex-col items-center justify-center rounded-full bg-[#f1eafd] text-[10px] text-[#43187f]">
                <Camera className="size-5" aria-hidden />
                Photo
              </span>
            )}
          </button>
          <Field icon={User} label="Name" value={name} onChange={typed(setName)} error={fieldError("Name")} className="flex-1" />
        </div>
        <Field icon={Phone} label="Phone" value={phone} onChange={typed(setPhone)} error={fieldError("Phone")} inputMode="tel" />
        <Field icon={GraduationCap} label="School" value={school} onChange={typed(setSchool)} error={fieldError("School")} />
        {more ? (
          <>
            <Field icon={IdCard} label="NIC (optional)" value={nic} onChange={typed(setNic)} />
            <Field icon={MapPin} label="Address (optional)" value={address} onChange={typed(setAddress)} />
          </>
        ) : (
          <button type="button" onClick={() => setMore(true)} className={LINK_BUTTON}>
            <Plus className="size-4" aria-hidden />
            NIC, address (if needed)
          </button>
        )}
      </div>

      <div className={CARD_BOX}>
        <p className="px-1 pb-1.5 text-[13px] font-bold">Class</p>
        {courseCount === 0 ? (
          <p className="rounded-xl bg-[#f1eafd] px-3 py-3 text-sm text-[#43187f]">There are no active courses yet, so nobody can be enrolled. Create one under Setup → Classes / Courses first.</p>
        ) : classes.length === 0 ? (
          <button type="button" onClick={() => { touched(); setSheet("class"); }} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#c3a5f0] bg-[#f1eafd] text-[15px] font-bold text-[#43187f]">
            <Plus className="size-5" aria-hidden />
            Choose class
          </button>
        ) : (
          <>
            {classes.map((c) => (
              <div key={c.course.id} className="mb-1.5 rounded-xl border border-[#e7e0f6] p-1.5">
                <div className="flex items-center gap-2.5 pb-1.5">
                  <ClassIcon icon={c.course.icon} className="size-9" />
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="block text-sm font-semibold break-words">{classTitle(c.course.label, c.course.hint)}</span>
                    <span className="block text-xs text-[#6b6485]">{c.course.hint}</span>
                  </span>
                  <button type="button" onClick={() => setClasses((list) => list.filter((x) => x.course.id !== c.course.id))} aria-label={`Remove ${classTitle(c.course.label, c.course.hint)}`} className="grid size-11 shrink-0 place-items-center text-[#6b6485]">
                    <X className="size-5" aria-hidden />
                  </button>
                </div>
                <TierSwitch label="Fee" tiers={feeTiers} value={c.tierId} onChange={(tierId) => setClasses((list) => list.map((x) => (x.course.id === c.course.id ? { ...x, tierId } : x)))} />
              </div>
            ))}
            <button type="button" onClick={() => { touched(); setSheet("class"); }} className={LINK_BUTTON}>
              <Plus className="size-4" aria-hidden />
              Another class
            </button>
          </>
        )}
        {classError && (
          <p ref={bringIntoView} role="alert" className="px-1 pt-1 text-xs text-[#b42318]">
            {classError}
          </p>
        )}
      </div>

      <PinnedBar>
        <button type="button" onClick={save} disabled={pending || courseCount === 0} className={`${PRIMARY_BUTTON} ${!name.trim() && classes.length === 0 ? "opacity-50" : ""}`}>
          {pending && <Loader2 className="size-5 animate-spin" aria-hidden />}
          {pending ? "Saving…" : classes.length > 1 ? `Save student · ${classes.length} classes` : "Save student"}
        </button>
      </PinnedBar>

      {sheet === "photo" && (
        <PhotoSheet onPick={(next) => { setPhoto(next); setSheet(null); }} onClose={close}>
          {photo && (
            <button type="button" onClick={() => { setPhoto(null); setSheet(null); }} className="h-11 w-full text-sm font-semibold text-[#b42318]">
              Remove photo
            </button>
          )}
        </PhotoSheet>
      )}
      {sheet === "card" && <CardSheet number={number} uid={uid} onNumber={setNumber} onUid={setUid} chip={chip} onClose={close} />}
      {sheet === "class" && (
        <ClassSheet
          streams={streams}
          loadSubjects={loadSubjects}
          loadCourses={loadCourses}
          unavailable={(id) => (classes.some((c) => c.course.id === id) ? "Already added" : null)}
          onPick={(course) => {
            setClasses((list) => [...list, { course, tierId: String(feeTiers[0]?.id ?? "") }]);
            setSheet(null);
          }}
          onClose={close}
        />
      )}
    </Screen>
  );
}
