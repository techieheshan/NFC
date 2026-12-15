"use client";

import { useCallback, useState } from "react";
import { Loader2, Nfc, QrCode } from "lucide-react";

import { QrScanner } from "@/components/scan/qr-scanner";
import type { useNfcScan } from "@/components/scan/use-nfc-scan";
import { normalizeCardNumber } from "@/lib/card-uid";

import { BottomSheet } from "./bottom-sheet";
import { Field, PRIMARY_BUTTON } from "./parts";

/**
 * The two card identifiers, shared by the new-student form and Edit details, with the same three ways in: type either one, scan the
 * QR (the printed number) or tap the card (the chip). Values are normalised with the server's own helpers (AGENTS.md rule 12); the
 * server normalises again regardless.
 */
export function CardSheet({ number, uid, onNumber, onUid, chip, onClose }: {
  number: string;
  uid: string;
  onNumber: (value: string) => void;
  onUid: (value: string) => void;
  /** The form's one-shot reader, so there is never a second scan running. */
  chip: ReturnType<typeof useNfcScan>;
  onClose: () => void;
}) {
  const [qrOpen, setQrOpen] = useState(false);
  // Stable: QrScanner keys its camera loop on this.
  const onDecode = useCallback((value: string) => onNumber(normalizeCardNumber(value)), [onNumber]);

  return (
    <BottomSheet title="Card" onClose={onClose}>
      <div className="flex items-start gap-2 pb-2">
        <Field icon={QrCode} label="Card number (printed)" value={number} onChange={onNumber} className="flex-1" />
        <button type="button" onClick={() => setQrOpen(true)} className="flex h-[52px] shrink-0 items-center gap-1.5 rounded-xl bg-[#f1eafd] px-3 text-sm font-bold text-[#43187f]">
          <QrCode className="size-[18px]" aria-hidden />
          Scan
        </button>
      </div>
      <div className="flex items-start gap-2 pb-2">
        <Field icon={Nfc} label="Card chip" value={uid} onChange={onUid} className="flex-1" />
        {chip.support !== "unsupported" && (
          <button
            type="button"
            onClick={() => (chip.scanning ? chip.stop() : void chip.start())}
            disabled={chip.support === "unknown"}
            className="flex h-[52px] shrink-0 items-center gap-1.5 rounded-xl bg-[#7c2fd6] px-3 text-sm font-bold text-white"
          >
            {chip.scanning ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : <Nfc className="size-[18px]" aria-hidden />}
            {chip.scanning ? "Tap now" : "Tap"}
          </button>
        )}
      </div>
      {chip.error && (
        <p role="alert" className="pb-2 text-sm text-[#b42318]">
          {chip.error}
        </p>
      )}
      <p className="pb-2 text-[13px] text-[#6b6485]">At least one is needed.</p>
      <button type="button" onClick={onClose} className={PRIMARY_BUTTON}>
        Done
      </button>
      <QrScanner open={qrOpen} onOpenChange={setQrOpen} onDecode={onDecode} />
    </BottomSheet>
  );
}
