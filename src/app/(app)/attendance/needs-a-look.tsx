"use client";

import { useState } from "react";
import { AlertTriangle, ChevronLeft, RefreshCw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { friendlyDate } from "@/lib/friendly-date";
import type { OutboxItem } from "@/lib/offline-store";
import { plainReason } from "@/lib/outbox-logic";

/** "14:20" -> "2:20 PM". The device's own wording of the time it believed it was. */
export function clock12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * "Needs a look" — marks the server REFUSED. They are never deleted by the app: each one stays here, with the
 * server's reason in plain words, until a person sends it again or removes it (and Remove asks first).
 * Its own screen, like the search view: the reader is paused while it is open, and the terminal does not scroll
 * behind a list.
 */
export function NeedsALook({
  items,
  today,
  busy,
  onBack,
  onSendAgain,
  onRemove,
}: {
  items: OutboxItem[];
  today: string;
  busy: boolean;
  onBack: () => void;
  onSendAgain: (clientRefs: string[]) => void;
  onRemove: (clientRefs: string[]) => void;
}) {
  const [removing, setRemoving] = useState<OutboxItem | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="size-11" onClick={onBack} aria-label="Back to the reader">
          <ChevronLeft className="size-6" aria-hidden />
        </Button>
        <p className="font-semibold">Needs a look</p>
      </div>

      {items.length > 0 ? (
        <p className="text-muted-foreground text-sm">
          The server did not accept {items.length === 1 ? "this mark" : "these marks"}. Nothing is deleted until you
          choose.
        </p>
      ) : (
        <p className="text-muted-foreground px-1 text-sm">Nothing needs a look.</p>
      )}

      <ul className="space-y-3">
        {items.map((i) => (
          <li key={i.clientRef} className="border-destructive bg-destructive-soft space-y-2 rounded-xl border p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="text-destructive mt-0.5 size-5 shrink-0" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold break-words">{i.studentName}</p>
                <p className="text-sm break-words">{i.course}</p>
                <p className="text-muted-foreground text-sm">
                  Marked {i.date === today ? "today" : friendlyDate(i.date)} at {clock12(i.at)}
                </p>
              </div>
            </div>
            <p className="text-sm break-words">
              <span className="font-semibold">Why: </span>
              {plainReason(i.failed?.reason)}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button className="min-h-12" disabled={busy} onClick={() => onSendAgain([i.clientRef])}>
                <RefreshCw className="size-4" aria-hidden />
                Send again
              </Button>
              <Button variant="outline" className="min-h-12" disabled={busy} onClick={() => setRemoving(i)}>
                <Trash2 className="size-4" aria-hidden />
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this mark?</DialogTitle>
            <DialogDescription>
              {removing?.studentName} · {removing?.course}. It will be deleted from this device and will never be
              sent. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="min-h-12" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              className="min-h-12"
              onClick={() => {
                if (removing) onRemove([removing.clientRef]);
                setRemoving(null);
              }}
            >
              Remove mark
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
