"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Loader2, Nfc, QrCode, Wallet, type LucideIcon } from "lucide-react";

import { useNfcScan } from "@/components/scan/use-nfc-scan";
import { formatCardUid, normalizeCardUid } from "@/lib/card-uid";
import { SubjectIcon } from "@/lib/subject-icons";

import { Face, PRIMARY_BUTTON } from "./parts";

/** How long the confirmation stays before the screen is ready for the next card by itself. */
const SHOWN_FOR_MS = 3000;

export type SavedSummary = {
  studentId?: number;
  name: string;
  cardNumber: string;
  cardUid: string;
  photo: string | null;
  classes: { title: string; teacher: string; fee: string; icon: string | null }[];
};

/**
 * Confirm, then get out of the way. The card reader is already on, so the next student's tap starts their registration straight from
 * here; otherwise the screen returns to scanning on its own. Registration takes no money: "Take payment" only opens Payment.
 */
export function SavedScreen({ summary, onDone, onTap, busy }: { summary: SavedSummary; onDone: () => void; onTap: (uid: string) => void; busy: boolean }) {
  const timer = useRef<number | undefined>(undefined);
  const taken = useRef(false);
  const stopClock = useCallback(() => window.clearTimeout(timer.current), []);

  // The long form before this one leaves the page scrolled down, which would hide the photo.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    timer.current = window.setTimeout(onDone, SHOWN_FOR_MS);
    return stopClock;
  }, [onDone, stopClock]);

  const reader = useNfcScan(
    (uid) => {
      // The card just registered may still be lying on the phone: it is not "the next student".
      if (taken.current || (summary.cardUid && normalizeCardUid(uid) === normalizeCardUid(summary.cardUid))) return;
      taken.current = true;
      stopClock();
      onTap(uid);
    },
    { continuous: true, autoStart: true },
  );

  return (
    <div className="-mx-4 -mt-3 -mb-6 bg-white pb-6 sm:-mt-6 lg:-mx-8 lg:-mt-8 lg:-mb-8">
      <div className="bg-[linear-gradient(180deg,#dff5e8,#fff)] pt-4 text-center">
        <div className="relative mx-auto size-[92px]">
          <Face name={summary.name} photo={summary.photo} className="size-[92px] text-3xl" />
          <span className="absolute -right-1.5 -bottom-1 grid size-9 place-items-center rounded-full border-[3px] border-white bg-[#147a45] text-white">
            <Check className="size-5" aria-hidden />
          </span>
        </div>
        <h1 className="px-4 pt-2 text-[22px] font-extrabold break-words">{summary.name}</h1>
        <p role="status" className="text-sm font-bold text-[#147a45]">Saved</p>
      </div>

      <dl className="mx-auto max-w-lg px-4 pt-2">
        {summary.classes.map((c) => (
          <Line key={c.title + c.teacher} icon={<SubjectIcon icon={c.icon} className="size-[18px] text-[#7c2fd6]" />} label="Class">
            <span className="block">{c.title}</span>
            <span className="block text-[13px] font-normal text-[#6b6485]">{[c.teacher, c.fee].filter(Boolean).join(" · ")}</span>
          </Line>
        ))}
        <Line icon={<Icon of={QrCode} />} label="Card">
          {summary.cardNumber || formatCardUid(summary.cardUid)}
        </Line>
        <Line icon={<Icon of={AlertTriangle} />} label="Admission">
          <span className="text-[#8a5200]">Not paid yet</span>
        </Line>
      </dl>

      {/* Right under the details, not pinned to the bottom: a tall phone would leave a gap between them. */}
      <div className="mx-auto max-w-lg px-4 pt-4">
        <div className="mb-3 h-1">
          <div className="xenon-countdown h-1 origin-left bg-[#7c2fd6]" style={{ animationDuration: `${SHOWN_FOR_MS}ms` }} />
        </div>
        {summary.studentId && (
          <Link href={`/payment-new/${summary.studentId}`} onClick={stopClock} className={PRIMARY_BUTTON}>
            <Wallet className="size-5" aria-hidden />
            Take payment
          </Link>
        )}
        <p className="flex min-h-7 items-center justify-center gap-1.5 pt-1 text-[13px] text-[#6b6485]">
          {busy ? (
            <><Loader2 className="size-4 animate-spin" aria-hidden /> Looking up the card…</>
          ) : reader.scanning ? (
            <><Nfc className="size-4" aria-hidden /> Or tap the next card</>
          ) : null}
        </p>
      </div>
    </div>
  );
}

function Icon({ of: Of }: { of: LucideIcon }) {
  return <Of className="size-[18px] text-[#7c2fd6]" aria-hidden />;
}

function Line({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-[#e7e0f6] px-1 py-2.5">
      <span className="shrink-0">{icon}</span>
      <dt className="w-[68px] shrink-0 text-[13px] text-[#6b6485]">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm font-semibold break-words">{children}</dd>
    </div>
  );
}
