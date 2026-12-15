import { Landmark } from "lucide-react";

/* The buttons the unsaved day and the saved day share, so they look and sit the same on both. */

/** One of the four places in the bottom bar: a picture over its word. */
export const BAR_BUTTON = "flex h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-center text-[11px] leading-tight font-bold";

/** Always on screen inside "Taken to bank"; grey until it can be used. */
export function BankButton({ disabled, onClick }: { disabled?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button" disabled={disabled} onClick={onClick}
      className="border-primary text-primary flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 text-base font-bold disabled:border-[#D5D1E0] disabled:bg-[#F4F3F8] disabled:text-[#8F8AA3]"
    >
      <Landmark className="size-5" aria-hidden /> Take money to bank
    </button>
  );
}
