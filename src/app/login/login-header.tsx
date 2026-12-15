"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { useNfcScan } from "@/components/scan/use-nfc-scan";
import { PUBLIC_TEXT } from "@/lib/quick-login-rules";

import { quickLogin } from "./quick-actions";

/**
 * The logo and name at the top of the sign-in page — and the card-reader signal.
 *
 * There is NO text about cards. The rings pulsing round the logo are the whole message, exactly as on the attendance counter:
 * rings moving = the reader is listening, so a staff card will sign in; no rings = it is not, use the password. That only stays true
 * if nothing else on this page moves for ever, so the glows are still and the logo does not float.
 *
 * `armed` is decided on the server (the feature is on, this device has signed in with a password once, and a password is not being asked
 * for). When it is false the reader is never started and the rings never show. `scanning` is the browser's own answer that the scan
 * really started, so the rings cannot show while the reader is dead.
 *
 * The first scan on an origin needs a tap in Chrome; if the automatic start is refused, the first touch anywhere on the page starts it.
 * Coming back to a hidden tab restarts it. Exactly one scan runs at a time (stop, then start).
 */
export function LoginHeader({ armed }: { armed: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const send = (uid: string) => {
    setMessage(null);
    startTransition(async () => {
      const r = await quickLogin("NFC", uid);
      if (r.ok) {
        router.replace("/");
        return;
      }
      if (r.code.startsWith("password:")) {
        router.replace(`/login?pw=1&u=${encodeURIComponent(r.code.slice("password:".length))}`);
        router.refresh();
        return;
      }
      setMessage(PUBLIC_TEXT[(r.code in PUBLIC_TEXT ? r.code : "unknown") as keyof typeof PUBLIC_TEXT]);
    });
  };

  const nfc = useNfcScan(send, { continuous: true, autoStart: armed });
  const listening = armed && nfc.scanning;

  useEffect(() => {
    if (!armed || nfc.support !== "supported") return;
    const restart = () => {
      nfc.stop();
      void nfc.start();
    };
    const onTouch = () => {
      if (!nfc.scanning) restart();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") restart();
    };
    document.addEventListener("pointerdown", onTouch);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("pointerdown", onTouch);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // `nfc.start` / `nfc.stop` only touch refs and state set functions; re-subscribing on every render would add nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed, nfc.support, nfc.scanning]);

  return (
    <div className="xenon-rise mb-8 flex flex-col items-center gap-3 text-center text-white">
      <div className="relative grid size-16 place-items-center">
        {listening && (
          <>
            <span aria-hidden className="xenon-card-ring absolute inset-0 rounded-2xl" />
            <span aria-hidden className="xenon-card-ring xenon-card-ring-2 absolute inset-0 rounded-2xl" />
            <span aria-hidden className="xenon-card-ring xenon-card-ring-3 absolute inset-0 rounded-2xl" />
          </>
        )}
        <span className="relative grid size-16 place-items-center rounded-2xl bg-white text-2xl font-bold shadow-lg" style={{ color: "#6b21b8" }}>
          X
        </span>
      </div>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Xenon</h1>
        <p className="text-sm" style={{ color: "rgba(255,255,255,0.85)" }}>Sign in to continue</p>
      </div>
      {armed && message && (
        <p role="alert" className="rounded-md px-3 py-2 text-sm" style={{ background: "rgba(255,255,255,0.95)", color: "#b00020" }}>
          {message}
        </p>
      )}
    </div>
  );
}
