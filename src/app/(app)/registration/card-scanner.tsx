"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, CreditCard, Loader2, QrCode, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { Identifier } from "./actions";
import { findHref } from "../search/links";
import { QrScanner } from "@/components/scan/qr-scanner";
import { useNfcScan } from "@/components/scan/use-nfc-scan";

/**
 * Registration start (board "Registration"): the big card tile, a QR scan, and "Name or number" — the same three things as the Search start,
 * built from the same shared pieces (`useNfcScan` armed on arrival, `QrScanner`, the `xenon-ring` pulse). Nothing about HOW a card is
 * identified changed: a tap sends `cardUid`, a QR scan or a typed number goes through the same `onIdentify`, and the server normalises and
 * decides new-or-known exactly as before (AGENTS 12).
 *   NFC tap  -> cardUid
 *   QR scan  -> cardNumber
 *   "Name or number" -> typing either identifier (two labelled fields, so staff know which is which), or Search to find a student by name.
 */
export function CardScanner({
  onIdentify,
  busy,
}: {
  onIdentify: (identifier: Identifier) => void;
  busy: boolean;
}) {
  const nfc = useNfcScan((uid) => onIdentify({ cardUid: uid }), { autoStart: true });
  const { support: nfcSupport, scanning, error: nfcError, start: startScan } = nfc;

  const [qrOpen, setQrOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [manualUid, setManualUid] = useState("");
  const [manualNumber, setManualNumber] = useState("");

  const canSubmitManual = manualUid.trim() !== "" || manualNumber.trim() !== "";
  const live = scanning && nfcSupport === "supported";
  const hint = nfcSupport === "unsupported" ? "No NFC here: scan the QR or type" : nfcError ? "Card reader off: tap here" : "Starting…";

  return (
    <div className="mx-auto flex max-w-md flex-col gap-3">
      <p className="text-primary bg-secondary w-fit rounded-full px-3 py-1 text-[13px] font-bold">Registration</p>
      <h1 className="sr-only">Registration</h1>

      {!typing && (
        <>
          {/* Armed on arrival: staff walk up holding a card, and a button press per student is a press per student across thousands.
              The tile is only the fallback for a browser that refused the automatic start (Chrome wants a gesture for the first scan). */}
          <button
            type="button"
            onClick={() => void startScan()}
            disabled={busy}
            aria-label={live ? "Card reader listening: tap a card to register or open a student" : "Turn the card reader on"}
            className={`relative isolate flex h-[340px] w-full flex-col items-center justify-center overflow-hidden rounded-[28px] transition-colors ${
              live ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground border-2 border-dashed"
            }`}
          >
            {live && (
              <span className="pointer-events-none absolute top-0 right-0 bottom-0 left-0 grid place-items-center">
                <span className="xenon-ring absolute size-52 rounded-full bg-white/35" aria-hidden />
                <span className="xenon-ring xenon-ring-2 absolute size-52 rounded-full bg-white/35" aria-hidden />
              </span>
            )}
            <CreditCard className="relative size-24" strokeWidth={1.5} aria-hidden />
            <span className="relative mt-3 text-base font-semibold">{busy ? "Looking up…" : live ? "Tap the card" : hint}</span>
          </button>

          {nfcError && (
            <p role="alert" className="text-destructive text-sm">
              {nfcError}
            </p>
          )}

          <button
            type="button"
            onClick={() => setQrOpen(true)}
            disabled={busy}
            className="bg-secondary text-secondary-foreground flex h-[76px] w-full items-center justify-center gap-3 rounded-[22px] text-lg font-semibold"
          >
            <QrCode className="size-7" aria-hidden />
            Scan QR
          </button>
          <button
            type="button"
            onClick={() => setTyping(true)}
            disabled={busy}
            className="bg-secondary text-secondary-foreground flex h-[76px] w-full items-center justify-center gap-3 rounded-[22px] text-lg font-semibold"
          >
            <Search className="size-7" aria-hidden />
            Name or number
          </button>

          <p className="text-muted-foreground text-center text-[12.5px]">
            Known card: the student opens. New card: the new-student form opens with the card filled in.
          </p>
        </>
      )}

      {typing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSubmitManual) return;
            onIdentify({
              cardUid: manualUid.trim() || undefined,
              cardNumber: manualNumber.trim() || undefined,
            });
          }}
          className="space-y-3 rounded-2xl border p-4"
        >
          <button type="button" onClick={() => setTyping(false)} className="text-primary -ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold">
            <ChevronLeft className="size-5" aria-hidden />
            Back
          </button>

          <Link href={findHref({})} className="bg-secondary text-secondary-foreground flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold">
            <Search className="size-5" aria-hidden />
            Find a student by name
          </Link>

          <p className="text-sm font-medium">Or enter the card</p>

          {/* Two labelled fields rather than one guess-the-format box: the two identifiers look nothing alike and are normalised differently. */}
          <div className="space-y-2">
            <Label htmlFor="manual-number">Card number</Label>
            <Input
              id="manual-number"
              value={manualNumber}
              onChange={(e) => setManualNumber(e.target.value)}
              placeholder="0186-0001-2000"
              autoComplete="off"
              spellCheck={false}
              inputMode="numeric"
              className="h-12"
            />
            <p className="text-muted-foreground text-xs">Printed on the card.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="manual-uid">Card UID</Label>
            <Input
              id="manual-uid"
              value={manualUid}
              onChange={(e) => setManualUid(e.target.value)}
              placeholder="04:A2:2B:9C"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="h-12"
            />
            <p className="text-muted-foreground text-xs">The NFC chip serial, for cards already tapped elsewhere.</p>
          </div>

          <Button type="submit" className="h-14 w-full gap-2 text-base" disabled={busy || !canSubmitManual}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
            Look up
          </Button>
        </form>
      )}

      <QrScanner open={qrOpen} onOpenChange={setQrOpen} onDecode={(value) => onIdentify({ cardNumber: value })} />
    </div>
  );
}
