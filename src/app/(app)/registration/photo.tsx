"use client";

import { useState } from "react";
import { Camera, ImageUp, Loader2 } from "lucide-react";

import { BottomSheet } from "./bottom-sheet";
import { SOFT_BUTTON } from "./parts";

/** Longest edge sent to the server. Cloudinary shrinks again to 400px. */
const MAX_EDGE = 900;
const JPEG_QUALITY = 0.85;

/** The file that is uploaded, and the same picture as text for showing it (nothing to release afterwards). */
export type Photo = { file: File; preview: string };

/**
 * Re-encodes the picked image to a modest JPEG before it ever hits the network. A phone camera file is several MB, which would push a
 * server action past its body limit and waste the terminal's bandwidth for pixels Cloudinary discards.
 */
export async function readPicture(file: File): Promise<Photo> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
  if (!blob) throw new Error("no picture");
  return { file: new File([blob], "photo.jpg", { type: "image/jpeg" }), preview: canvas.toDataURL("image/jpeg", JPEG_QUALITY) };
}

export function PhotoSheet({ title = "Student photo", onPick, onClose, children }: {
  title?: string;
  onPick: (photo: Photo) => void;
  onClose: () => void;
  /** Extra buttons under the two choices (Remove, Upload). */
  children?: React.ReactNode;
}) {
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState(false);

  async function accept(file: File | undefined) {
    if (!file) return;
    setWorking(true);
    setFailed(false);
    try {
      onPick(await readPicture(file));
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  return (
    <BottomSheet title={title} onClose={onClose}>
      <div className="space-y-2">
        <label className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#7c2fd6] text-base font-bold text-white">
          {working ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Camera className="size-5" aria-hidden />}
          Take photo
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void accept(e.target.files?.[0])} />
        </label>
        <label className={`${SOFT_BUTTON} cursor-pointer`}>
          <ImageUp className="size-5" aria-hidden />
          Choose from gallery
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void accept(e.target.files?.[0])} />
        </label>
        {children}
        {failed && (
          <p role="alert" className="text-center text-sm text-[#b42318]">
            Couldn&apos;t use that picture. Try another one.
          </p>
        )}
        <p className="text-center text-[13px] text-[#6b6485]">Optional. Can be added later.</p>
      </div>
    </BottomSheet>
  );
}
