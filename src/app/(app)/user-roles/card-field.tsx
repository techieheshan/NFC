"use client";

import { useState } from "react";
import { Nfc } from "lucide-react";

import { useNfcScan } from "@/components/scan/use-nfc-scan";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * A staff card number: tap the card on this device, or type it. One box named `uid`, no label for the card, and nothing is required here
 * (the form decides). The first value is only a starting point (rule 17): a refused form echoes what was typed.
 */
export function CardField({ id = "uid", start = "", required = false, title = "Card (optional)" }: { id?: string; start?: string; required?: boolean; title?: string }) {
  const [uid, setUid] = useState(start);
  const nfc = useNfcScan((read) => setUid(read));
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{title}</Label>
      <Button type="button" variant="outline" className="min-h-11 w-full gap-2" disabled={nfc.support === "unsupported"} onClick={() => nfc.start()}>
        <Nfc className="size-4" aria-hidden />
        {nfc.scanning ? "Tap the card now…" : "Tap the card"}
      </Button>
      {nfc.error && <p role="alert" className="text-destructive text-sm">{nfc.error}</p>}
      <Input id={id} name="uid" value={uid} onChange={(e) => setUid(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="or type the card number" className="h-11 font-mono" required={required} />
    </div>
  );
}
