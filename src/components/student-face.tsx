"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/**
 * A student's photo in a list, big enough to recognise the face; tap it to see the whole picture. The same stored photo
 * is used both times (no new address is made for it).
 */
export function StudentFace({ src, name, fallback }: { src: string | null; name: string; fallback: ReactNode }) {
  const [open, setOpen] = useState(false);
  // The address that failed to load, so a missing file shows the fallback instead of the browser's broken picture.
  const [broken, setBroken] = useState<string | null>(null);
  const box = "bg-secondary text-primary grid h-[88px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-xl text-lg font-semibold";
  if (!src || broken === src) return <span className={box}>{fallback}</span>;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label={`See the photo of ${name}`} className={`${box} focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- stored, already-compressed photo; same pattern as the student profile */}
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover object-[center_25%]"
            onError={() => setBroken(src)}
            // It may have failed before this code was running: then no error event comes.
            ref={(img) => {
              if (img?.complete && img.naturalWidth === 0) setBroken(src);
            }}
          />
        </button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="flex flex-col gap-3 sm:max-w-md">
        <DialogTitle className="text-lg font-bold break-words">{name}</DialogTitle>
        <DialogDescription className="sr-only">The student&apos;s photo.</DialogDescription>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={`Photo of ${name}`} className="bg-secondary max-h-[70vh] w-full rounded-xl object-contain" />
        <Button variant="outline" className="h-12" onClick={() => setOpen(false)}>Close</Button>
      </DialogContent>
    </Dialog>
  );
}
