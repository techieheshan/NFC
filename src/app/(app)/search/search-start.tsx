"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, QrCode, Search } from "lucide-react";

import { QrScanner } from "@/components/scan/qr-scanner";
import { useNfcScan } from "@/components/scan/use-nfc-scan";
import type { StudentBrief } from "@/lib/students";

import { findHref, PAYMENTS_TAB } from "./links";
import { playReject } from "../attendance/sounds";

/**
 * Search v2 — Start. The board's three things: the big card tile, a QR scan, and "Name or number".
 *
 * Built from the SAME shared pieces Registration and the Payment start use — `useNfcScan` (armed on arrival, one
 * permission flow, one set of messages), `QrScanner`, and the `xenon-ring` pulse (which already stops moving under
 * prefers-reduced-motion) — and changes neither of them. A tapped or scanned card opens that student's profile through
 * the existing guarded `resolveCard`.
 */
export function SearchStart({
  resolveCard,
}: {
  resolveCard: (input: { cardUid?: string; cardNumber?: string }) => Promise<StudentBrief | null>;
}) {
  const router = useRouter();
  const [qrOpen, setQrOpen] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(false);
  // A second tap while the first is being looked up must not start a second lookup.
  const busy = useRef(false);

  const open = useCallback(
    async (input: { cardUid?: string; cardNumber?: string }) => {
      if (busy.current) return;
      busy.current = true;
      setNotFound(false);
      setFailed(false);
      setOpening(true);
      try {
        const student = await resolveCard(input);
        if (student) {
          // stay busy while the profile loads: a stray tap must not open it twice
          router.push(`/students/${student.id}`);
          return;
        }
        setNotFound(true);
        playReject();
      } catch {
        setFailed(true);
        playReject();
      }
      busy.current = false;
      setOpening(false);
    },
    [resolveCard, router],
  );

  // Stays on after every card, so an unknown card or a lost connection does not stop the next tap.
  const nfc = useNfcScan((cardUid) => void open({ cardUid }), { continuous: true, autoStart: true });
  const live = nfc.scanning && nfc.support === "supported";
  const hint = nfc.support === "unsupported" ? "No NFC here: scan the QR or search" : nfc.error ? "Card reader off: tap here" : "Starting…";

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-3">
      {(notFound || failed) && (
        <p role="alert" className="rounded-2xl border border-amber-600 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
          {failed ? "Couldn't reach the server. Check the connection and try again." : "Card not recognised. Register it first, or search by name."}
        </p>
      )}

      <button
        type="button"
        // Never a second scan beside a live one: each card would then be read twice.
        onClick={() => void (live || nfc.start())}
        aria-label={live ? "Card reader listening: tap a card to open the profile" : "Turn the card reader on"}
        className={`relative isolate flex h-72 w-full flex-col items-center justify-center overflow-hidden rounded-3xl transition-colors ${
          live ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground border-2 border-dashed"
        }`}
      >
        {live && (
          <span className="pointer-events-none absolute top-0 right-0 bottom-0 left-0 grid place-items-center">
            <span className="xenon-ring absolute size-44 rounded-full bg-white/35" aria-hidden />
            <span className="xenon-ring xenon-ring-2 absolute size-44 rounded-full bg-white/35" aria-hidden />
          </span>
        )}
        <CreditCard className="relative size-24" strokeWidth={1.5} aria-hidden />
        <span className="relative mt-3 text-base font-semibold">{opening ? "Opening…" : live ? "Tap a card" : hint}</span>
      </button>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="bg-secondary text-secondary-foreground flex h-20 flex-col items-center justify-center gap-1 rounded-3xl text-sm font-semibold"
        >
          <QrCode className="size-8" aria-hidden />
          Scan QR
        </button>
        <Link
          href={findHref({})}
          className="bg-secondary text-secondary-foreground flex h-20 flex-col items-center justify-center gap-1 rounded-3xl text-sm font-semibold"
        >
          <Search className="size-8" aria-hidden />
          Name or number
        </Link>
      </div>

      <Link href={PAYMENTS_TAB} className="text-primary mx-auto inline-flex min-h-11 items-center px-3 text-sm font-medium underline-offset-4 hover:underline">
        Search payments instead
      </Link>

      <QrScanner open={qrOpen} onOpenChange={setQrOpen} onDecode={(value) => void open({ cardNumber: value })} />
    </div>
  );
}
