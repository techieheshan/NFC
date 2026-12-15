"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** A panel that slides over the bottom of the screen. Never taller than the screen: its body scrolls inside it. */
export function BottomSheet({ title, onClose, children, tall = false }: { title: string; onClose: () => void; children: React.ReactNode; tall?: boolean }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={title} className={`mx-auto flex max-h-[90%] w-full max-w-lg flex-col rounded-t-[22px] bg-white text-[#1b1526] ${tall ? "h-[90%]" : ""}`}>
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-[#d9d2ea]" />
        <div className="flex shrink-0 items-center justify-between gap-2 pr-1 pl-3">
          <p className="min-w-0 py-2 text-[17px] font-bold break-words">{title}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 shrink-0 place-items-center">
            <X className="size-5 text-[#6b6485]" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">{children}</div>
      </div>
    </div>
  );
}
