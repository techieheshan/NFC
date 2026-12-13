import { AlertTriangle } from "lucide-react";

/** Orange "careful" box, the same on the list and in the form. */
export const WARN = "flex items-start gap-2 rounded-xl border border-[#E8851C] bg-[#FFE9CF] p-3 text-sm text-[#6B3200]";

export function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className={WARN}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
