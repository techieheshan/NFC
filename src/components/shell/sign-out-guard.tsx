"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";

import { syncMarks } from "@/app/(app)/attendance/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { colomboNow } from "@/lib/colombo-time";
import { idbOutboxStore } from "@/lib/offline-store";
import { unsentBeforeSignOut } from "@/lib/outbox-logic";

/**
 * Sign out, with a warning when marks have not been sent yet (build batch 2b).
 *
 * It is still a plain <form> posting to the server action, so it works before the page has hydrated (the
 * terminal's common case). Once hydrated, a tap first tries to send what is waiting — the same thing "Switch
 * user" does — and only if marks are still on this device (waiting, or refused and kept) does it stop and ask.
 * Offline there is nothing to send, so it asks at once. It never deletes a mark: they stay on the device.
 */
export function SignOutGuard({ action, children }: { action: () => Promise<void>; children: ReactNode }) {
  const [unsent, setUnsent] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);

  const submit = () => {
    confirmed.current = true;
    form.current?.requestSubmit();
  };

  return (
    <>
      <form
        ref={form}
        action={action}
        onSubmit={(e) => {
          if (confirmed.current) return; // this is the deliberate second tap: let the action run
          e.preventDefault();
          start(async () => {
            // Never lets the check itself stop the sign-out: an unreadable store or a hang reads as 0 and signs out normally.
            const count = await unsentBeforeSignOut(idbOutboxStore, syncMarks, colomboNow().date);
            if (count > 0) setUnsent(count);
            else submit();
          });
        }}
        aria-busy={pending}
      >
        {children}
      </form>

      <Dialog open={unsent !== null} onOpenChange={(o) => !o && setUnsent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {unsent} mark{unsent === 1 ? " has" : "s have"} not been sent yet
            </DialogTitle>
            <DialogDescription>
              {unsent === 1 ? "It stays" : "They stay"} on this device and {unsent === 1 ? "is" : "are"} sent when someone signs in
              here with a connection, under that person&apos;s name. Stay signed in until the connection is back if you
              can.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" className="min-h-12" onClick={() => setUnsent(null)}>
              Stay signed in
            </Button>
            <Button
              variant="destructive"
              className="min-h-12"
              disabled={pending}
              onClick={() => {
                setUnsent(null);
                submit();
              }}
            >
              Sign out anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
