"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { GraduationCap, IdCard, Link as LinkIcon, Loader2, Lock, MapPin, Nfc, Pencil, Phone, Plus, QrCode, Trash2, User, Wallet } from "lucide-react";

import { useNfcScan } from "@/components/scan/use-nfc-scan";
import { formatCardUid, normalizeCardUid } from "@/lib/card-uid";

import type { ActionState, ChangeFeeResult, CoursePick, EnrolmentView, Identifier, StudentView, SubjectPick } from "./actions";
import { BottomSheet } from "./bottom-sheet";
import { CardSheet } from "./card-sheet";
import { ChangeFeeDialog, isChargeableTier } from "./change-fee-dialog";
import { ClassSheet } from "./class-sheet";
import { CARD_BOX, ClassIcon, Face, Field, LINK_BUTTON, PRIMARY_BUTTON, PinnedBar, SOFT_BUTTON, Screen, TierSwitch, classTitle, type FeeTierOption, type StreamPick } from "./parts";
import { PhotoSheet, type Photo } from "./photo";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

type Actions = {
  removeEnrolment: Action;
  addEnrolment: Action;
  updateStudent: Action;
  updatePhoto: Action;
  attachIdentifier: Action;
};

/** One server action from a button: waiting, the refusal in its own words, and what to do when it worked. */
function useSend(action: Action, done: () => void) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const send = (fields: Record<string, string | Blob>) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    start(async () => {
      try {
        const result = await action({ ok: false }, form);
        if (result.ok) {
          setError(null);
          done();
        } else {
          setError(result.error ?? "That didn't work. Try again.");
        }
      } catch {
        setError("That didn't go through. Check the connection and try again.");
      }
    });
  };
  return { pending, error, send, clear: () => setError(null) };
}

export function ExistingStudent({ student, captured, streams, loadSubjects, loadCourses, feeTiers, actions, changeFee, onChanged, onBack }: {
  student: StudentView;
  /** What this visit's scan captured, so a missing identifier can be filled. */
  captured: Identifier;
  streams: StreamPick[];
  loadSubjects: (streamId: number) => Promise<SubjectPick[]>;
  loadCourses: (input: { subjectId?: number; all?: boolean }) => Promise<CoursePick[]>;
  feeTiers: FeeTierOption[];
  actions: Actions;
  /** Present only for an ADMIN (the action refuses anyone else regardless). */
  changeFee?: (enrolmentId: number, feeTierId: number) => Promise<ChangeFeeResult>;
  onChanged: () => void;
  onBack: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [adding, setAdding] = useState<"class" | CoursePick | null>(null);
  const [tierId, setTierId] = useState("");
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [attaching, setAttaching] = useState<string | null>(null);

  /** The student was found by one identifier but is missing the other, and this visit captured it. */
  const missing: { kind: "cardUid" | "cardNumber"; value: string } | null =
    !student.cardUid && captured.cardUid
      ? { kind: "cardUid", value: captured.cardUid }
      : !student.cardNumber && captured.cardNumber
        ? { kind: "cardNumber", value: captured.cardNumber }
        : null;

  const adder = useSend(actions.addEnrolment, () => { setAdding(null); onChanged(); });
  const uploader = useSend(actions.updatePhoto, () => { setPhotoOpen(false); setPhoto(null); onChanged(); });
  const linker = useSend(actions.attachIdentifier, () => { setAttaching(null); onChanged(); });

  const activeCourseIds = student.enrolments.filter((e) => e.status === "ACTIVE").map((e) => e.courseId);
  const open = student.enrolments.find((e) => e.id === openId) ?? null;
  const changeable = (e: EnrolmentView) => e.status === "ACTIVE" && isChangeable(e, feeTiers);
  const closeOpen = () => setOpenId(null);

  const photoSheet = photoOpen && (
    <PhotoSheet title={student.photoUrl ? "Replace photo" : "Add photo"} onPick={(next) => { setPhoto(next); uploader.clear(); }} onClose={() => { setPhotoOpen(false); setPhoto(null); uploader.clear(); }}>
      {photo && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.preview} alt="New photo" className="mx-auto size-24 rounded-full object-cover" />
          <button type="button" disabled={uploader.pending} onClick={() => uploader.send({ studentId: String(student.id), photo: photo.file })} className={PRIMARY_BUTTON}>
            {uploader.pending ? "Saving…" : "Use this photo"}
          </button>
        </>
      )}
      <Refusal>{uploader.error}</Refusal>
    </PhotoSheet>
  );

  if (editing) {
    return (
      <>
        <EditStudent student={student} action={actions.updateStudent} onPhoto={() => setPhotoOpen(true)} onDone={() => { setEditing(false); onChanged(); }} onBack={() => setEditing(false)} />
        {photoSheet}
      </>
    );
  }

  return (
    <Screen
      title="Student"
      onBack={onBack}
      backLabel="Scan another"
      band={
        <div className="mt-1 flex items-center gap-3">
          <button type="button" onClick={() => setPhotoOpen(true)} aria-label={student.photoUrl ? "Replace photo" : "Add photo"} className="shrink-0 rounded-full ring-2 ring-white">
            <Face name={student.name} photo={student.photoUrl} className="size-16 text-xl" />
          </button>
          <div className="min-w-0 flex-1 leading-snug">
            <p className="text-[19px] font-bold break-words">{student.name}</p>
            <p className="truncate font-mono text-[13px] text-white/85">{student.cardNumber ?? (student.cardUid ? formatCardUid(student.cardUid) : "no card")}</p>
            <span className={`mt-0.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${student.admissionPaid ? "bg-[#e4f6ec] text-[#147a45]" : "bg-[#fff1d6] text-[#8a5200]"}`}>
              {student.admissionPaid ? "Admission paid" : "Admission not paid"}
            </span>
          </div>
        </div>
      }
    >
      {missing && (
        <div className={`${CARD_BOX} flex items-center gap-2 px-3`}>
          <p className="min-w-0 flex-1 text-sm">
            No {missing.kind === "cardUid" ? "card chip" : "card number"} saved yet:{" "}
            <span className="font-mono font-semibold break-all">{missing.kind === "cardUid" ? formatCardUid(missing.value) : missing.value}</span>
          </p>
          <button type="button" onClick={() => setAttaching(missing.value)} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#7c2fd6] px-3 text-sm font-bold text-white">
            <LinkIcon className="size-4" aria-hidden />
            Add
          </button>
        </div>
      )}

      <div className={`${CARD_BOX} px-3`}>
        <Detail icon={Phone} value={student.phone} />
        <Detail icon={GraduationCap} value={student.school} />
        {student.nic && <Detail icon={IdCard} value={student.nic} />}
        {student.address && <Detail icon={MapPin} value={student.address} />}
        <div className="text-right">
          <button type="button" onClick={() => setEditing(true)} className={LINK_BUTTON}>
            <Pencil className="size-4" aria-hidden />
            Edit details
          </button>
        </div>
      </div>

      <div className={CARD_BOX}>
        <h2 className="px-1 pb-1.5 text-[13px] font-bold">Classes</h2>
        {student.enrolments.length === 0 && <p className="px-1 text-sm text-[#6b6485]">No classes yet.</p>}
        <ul className="space-y-1.5">
          {student.enrolments.map((e) => (
            <EnrolmentRow key={e.id} enrolment={e} canChangeFee={changeFee !== undefined && changeable(e)} onOpen={() => setOpenId(e.id)} />
          ))}
        </ul>
        <button type="button" onClick={() => { adder.clear(); setAdding("class"); }} className={LINK_BUTTON}>
          <Plus className="size-4" aria-hidden />
          Add class
        </button>
      </div>

      <PinnedBar>
        <Link href={`/payment-new/${student.id}`} className={PRIMARY_BUTTON}>
          <Wallet className="size-5" aria-hidden />
          Take payment
        </Link>
      </PinnedBar>

      {open && changeFee && changeable(open) && (
        <ChangeFeeDialog
          key={`${open.id}:${open.feeTierId}`}
          enrolment={open}
          feeTiers={feeTiers}
          changeFeeTier={changeFee}
          onChanged={onChanged}
          onClose={closeOpen}
        >
          <RemoveClass enrolment={open} action={actions.removeEnrolment} onRemoved={() => { closeOpen(); onChanged(); }} />
        </ChangeFeeDialog>
      )}
      {open && !(changeFee && changeable(open)) && (
        <BottomSheet key={open.id} title={classTitle(open.course, open.teacher)} onClose={closeOpen}>
          <ClassDetails enrolment={open} adminOnlyNote={!changeFee && changeable(open)}>
            <RemoveClass enrolment={open} action={actions.removeEnrolment} onRemoved={() => { closeOpen(); onChanged(); }} />
          </ClassDetails>
        </BottomSheet>
      )}

      {adding === "class" && (
        <ClassSheet
          streams={streams}
          loadSubjects={loadSubjects}
          loadCourses={loadCourses}
          unavailable={(id) => (activeCourseIds.includes(id) ? "Already enrolled" : null)}
          onPick={(course) => { setTierId(String(feeTiers[0]?.id ?? "")); setAdding(course); }}
          onClose={() => setAdding(null)}
        />
      )}
      {adding !== null && adding !== "class" && (
        <BottomSheet title="Add class" onClose={() => !adder.pending && setAdding(null)}>
          <div className="flex items-center gap-3 pb-3">
            <ClassIcon icon={adding.icon} />
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block text-[15px] font-semibold break-words">{classTitle(adding.label, adding.hint)}</span>
              <span className="block text-[13px] text-[#6b6485]">{adding.hint}</span>
            </span>
          </div>
          <TierSwitch label="Fee" tiers={feeTiers} value={tierId} onChange={setTierId} />
          <div className="space-y-2 pt-3">
            <Refusal>{adder.error}</Refusal>
            <button type="button" disabled={adder.pending} onClick={() => adder.send({ studentId: String(student.id), courseId: String(adding.id), feeTierId: tierId })} className={PRIMARY_BUTTON}>
              {adder.pending ? "Saving…" : "Add class"}
            </button>
          </div>
        </BottomSheet>
      )}

      {photoSheet}

      {attaching !== null && missing && (
        <BottomSheet title={missing.kind === "cardUid" ? "Add card chip" : "Add card number"} onClose={() => { setAttaching(null); linker.clear(); }}>
          <Field icon={missing.kind === "cardUid" ? Nfc : QrCode} label={`Link to ${student.name}`} value={attaching} onChange={setAttaching} />
          <div className="space-y-2 pt-3">
            <Refusal>{linker.error}</Refusal>
            <button type="button" disabled={linker.pending || !attaching.trim()} onClick={() => linker.send({ studentId: String(student.id), kind: missing.kind, value: attaching })} className={PRIMARY_BUTTON}>
              {linker.pending ? "Saving…" : "Add to student"}
            </button>
          </div>
        </BottomSheet>
      )}
    </Screen>
  );
}

function EditStudent({ student, action, onPhoto, onDone, onBack }: { student: StudentView; action: Action; onPhoto: () => void; onDone: () => void; onBack: () => void }) {
  // Held here and sent from here, so a refused save keeps every edit (AGENTS.md rule 14).
  const [name, setName] = useState(student.name);
  const [phone, setPhone] = useState(student.phone ?? "");
  const [school, setSchool] = useState(student.school ?? "");
  const [nic, setNic] = useState(student.nic ?? "");
  const [address, setAddress] = useState(student.address ?? "");
  const [number, setNumber] = useState(student.cardNumber ?? "");
  const [uid, setUid] = useState(student.cardUid ?? "");
  const [cardOpen, setCardOpen] = useState(false);
  const chip = useNfcScan((value) => setUid(normalizeCardUid(value)));
  const saver = useSend(action, onDone);

  return (
    <Screen title="Edit details" onBack={onBack}>
      <div className={`${CARD_BOX} space-y-1.5`}>
        <div className="flex items-start gap-2">
          <button type="button" onClick={onPhoto} aria-label={student.photoUrl ? "Replace photo" : "Add photo"} className="shrink-0">
            <Face name={student.name} photo={student.photoUrl} />
          </button>
          <Field icon={User} label="Name" value={name} onChange={setName} className="flex-1" />
        </div>
        <Field icon={Phone} label="Phone" value={phone} onChange={setPhone} inputMode="tel" />
        <Field icon={GraduationCap} label="School" value={school} onChange={setSchool} />
        <Field icon={IdCard} label="NIC (optional)" value={nic} onChange={setNic} />
        <Field icon={MapPin} label="Address (optional)" value={address} onChange={setAddress} />
        <button type="button" onClick={() => setCardOpen(true)} className="flex min-h-[52px] w-full items-center gap-2.5 rounded-xl border-[1.5px] border-[#c9b5ee] px-3 text-left">
          <QrCode className="size-[18px] shrink-0 text-[#7c2fd6]" aria-hidden />
          <span className="min-w-0 leading-tight">
            <span className="block text-[11px] text-[#6b6485]">Card (number and chip)</span>
            <span className="block truncate font-mono text-[15px]">{[number, uid && formatCardUid(uid)].filter(Boolean).join(" · ") || "no card"}</span>
          </span>
        </button>
      </div>

      <PinnedBar>
        <div className="space-y-2">
          <Refusal>{saver.error}</Refusal>
          <button type="button" disabled={saver.pending} onClick={() => saver.send({ studentId: String(student.id), name, phone, school, nic, address, cardNumber: number, cardUid: uid })} className={PRIMARY_BUTTON}>
            {saver.pending && <Loader2 className="size-5 animate-spin" aria-hidden />}
            {saver.pending ? "Saving…" : "Save changes"}
          </button>
        </div>
      </PinnedBar>

      {cardOpen && <CardSheet number={number} uid={uid} onNumber={setNumber} onUid={setUid} chip={chip} onClose={() => { chip.stop(); setCardOpen(false); }} />}
    </Screen>
  );
}

function Detail({ icon: Icon, value }: { icon: typeof Phone; value: string | null }) {
  return (
    <p className="flex items-center gap-2.5 py-1 text-sm">
      <Icon className="size-[18px] shrink-0 text-[#7c2fd6]" aria-hidden />
      <span className="min-w-0 break-words">{value ?? "—"}</span>
    </p>
  );
}

function Refusal({ children }: { children: string | null }) {
  return children ? (
    <p role="alert" className="rounded-xl bg-[#fdeceb] px-3 py-2 text-sm text-[#b42318]">
      {children}
    </p>
  ) : null;
}

/** "3 payments · 12 attendance": why a class can no longer be removed. */
function historyOf(e: EnrolmentView): string {
  return [e.payments > 0 ? `${e.payments} payment${e.payments === 1 ? "" : "s"}` : null, e.attendance > 0 ? `${e.attendance} attendance` : null].filter(Boolean).join(" · ");
}

/** "Change fee" is offered only on a course that charges something (never on a Free one). */
function isChangeable(e: EnrolmentView, feeTiers: FeeTierOption[]): boolean {
  const tier = feeTiers.find((t) => t.id === e.feeTierId);
  return tier !== undefined && isChargeableTier(tier);
}

/** One class on the student's page. Tapping it opens its own sheet (fee, remove). */
export function EnrolmentRow({ enrolment, onOpen, canChangeFee = false }: { enrolment: EnrolmentView; onOpen: () => void; canChangeFee?: boolean }) {
  const title = classTitle(enrolment.course, enrolment.teacher);
  const history = historyOf(enrolment);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-[#e7e0f6] p-1.5 text-left"
        aria-label={canChangeFee ? `Change fee for ${title}` : undefined}
      >
        <ClassIcon icon={enrolment.subjectIcon} className="size-9" />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block text-sm font-semibold break-words">{title}</span>
          <span className="block text-[13px]">{enrolment.teacher}</span>
          {history && <span className="block text-[11.5px] text-[#6b6485]">{history}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="rounded-lg bg-[#f1eafd] px-2 py-0.5 text-xs font-bold text-[#43187f]">{enrolment.feeTier}</span>
          {enrolment.status === "DROPPED" && <span className="rounded-lg bg-[#f4f2f8] px-2 py-0.5 text-xs font-semibold text-[#6b6485]">Dropped</span>}
        </span>
      </button>
    </li>
  );
}

/** A class sheet where the fee cannot be changed: who teaches it, what it is on, and (for staff) why there is no fee control. */
export function ClassDetails({ enrolment, adminOnlyNote = false, children }: { enrolment: EnrolmentView; adminOnlyNote?: boolean; children?: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="-mt-1 text-sm">{enrolment.teacher}</p>
      <p className="text-sm">
        Fee: <strong>{enrolment.feeTier}</strong>
        {enrolment.status === "DROPPED" && " · Dropped"}
      </p>
      {adminOnlyNote && <p className="text-[13px] text-[#6b6485]">Only an admin can change the fee tier.</p>}
      {children}
    </div>
  );
}

/**
 * Removing is offered only while the class has no history — no payment, no attendance mark — and asks once first. With history the
 * sheet says why, so staff learn the rule from the screen; the server re-checks it either way.
 */
function RemoveClass({ enrolment, action, onRemoved }: { enrolment: EnrolmentView; action: Action; onRemoved: () => void }) {
  const [asking, setAsking] = useState(false);
  const remover = useSend(action, onRemoved);

  if (enrolment.payments > 0 || enrolment.attendance > 0) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-[#f4f2f8] px-3 py-2.5 text-[13px] text-[#6b6485]">
        <Lock className="size-[18px] shrink-0" aria-hidden />
        Cannot be removed: {historyOf(enrolment)}.
      </p>
    );
  }

  return (
    <>
      <Refusal>{remover.error}</Refusal>
      {asking ? (
        <div className="space-y-2 rounded-2xl border border-[#f3c0bb] p-2">
          <p className="px-1 text-sm">Remove this class? It has no payments or attendance yet.</p>
          <button type="button" disabled={remover.pending} onClick={() => remover.send({ enrolmentId: String(enrolment.id) })} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#b42318] text-base font-bold text-white disabled:opacity-50">
            <Trash2 className="size-5" aria-hidden />
            {remover.pending ? "Removing…" : "Remove class"}
          </button>
          <button type="button" onClick={() => setAsking(false)} className={SOFT_BUTTON}>
            Keep it
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className="flex h-11 w-full items-center justify-center gap-2 text-sm font-semibold text-[#b42318]">
          <Trash2 className="size-4" aria-hidden />
          Remove class
        </button>
      )}
    </>
  );
}
