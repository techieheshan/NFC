import type { Counters } from "@/lib/outbox-logic";

/**
 * Marked here today · Sent · Waiting (build batch 2c, canvas board 40).
 *
 * Grey, green, orange — and each tile also carries its WORD, so colour is never the only signal. Marked here is
 * always Sent + Waiting. The numbers come from this device's own outbox and its per-day Sent count, so they read
 * the same offline and online. Plain markup, no client code of its own.
 */
export function CounterTiles({ counters, compact = false }: { counters: Counters; compact?: boolean }) {
  const tiles = [
    { key: "marked", label: "Marked here today", value: counters.markedHere, cls: "border-[#CFC6E6] bg-[#F1EFF6] text-[#1A1530]" },
    { key: "sent", label: "Sent", value: counters.sent, cls: "border-[#2E9E5B] bg-[#D6F2DF] text-[#0B4A24]" },
    { key: "waiting", label: "Waiting", value: counters.waiting, cls: "border-[#E8851C] bg-[#FFE9CF] text-[#6B3200]" },
  ] as const;

  return (
    <div className="grid grid-cols-3 gap-2 print:hidden" role="group" aria-label="Marks on this device today">
      {tiles.map((t) => (
        <div key={t.key} data-tile={t.key} className={`rounded-xl border px-2 text-center ${compact ? "py-1" : "py-2"} ${t.cls}`}>
          <p className={`${compact ? "text-xl" : "text-[28px]"} leading-none font-bold tabular-nums`}>{t.value}</p>
          <p className={`${compact ? "mt-0.5 text-[11px]" : "mt-1 text-xs"} leading-tight font-semibold`}>{t.label}</p>
        </div>
      ))}
    </div>
  );
}
