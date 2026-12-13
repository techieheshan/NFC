"use client";

import { useRef, useState } from "react";
import { Ban, CheckCircle2, ChevronDown, ChevronUp, Printer, Receipt as ReceiptIcon } from "lucide-react";

import { reprintTransaction } from "@/app/(app)/receipts/actions";
import { ReceiptView } from "@/app/(app)/payment/receipt";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { to12Hour } from "@/lib/colombo-time";
import { friendlyDate } from "@/lib/friendly-date";
import type { ReceiptCursor, ReceiptTile, TileLine } from "@/lib/receipt-lookup";
import type { TransactionSummary } from "@/lib/receipts";

import { moreReceipts } from "./actions";

/** A tile shows this many payment lines before "+N more" (which opens the rest in place). */
const SHOWN_LINES = 3;

/**
 * The receipt tiles, "Show more", and Reprint.
 *
 * One compact tile per receipt, card number first because staff look people up by card:
 *   row 1  card number (large, mono) · student name · total
 *   row 2  time · taken by · XN number · "N lines" · Reprint
 *   rows   one short line per payment — month · class · tier — with a Half month / No charge chip
 *
 * Reprint is the EXISTING `reprintTransaction` (ADMIN + STAFF, read-only) and the EXISTING
 * `ReceiptView` paper in the shared dialog, exactly as /receipts does it: the receipt is
 * re-read from the server when Reprint is tapped, not printed from this list, so one that was
 * cancelled a minute ago comes off the printer with its CANCELLED band. There is no Cancel here.
 *
 * Nothing is computed in the browser: the number, the total, the lines and the tier names are the
 * server's. The list is keyed by the page on the day/search, so a new day or search remounts it
 * (AGENTS rule 17) instead of syncing props into state.
 */
export function ReceiptList({
  receipts,
  today,
  day,
  next,
}: {
  receipts: ReceiptTile[];
  /** The Colombo date the server passes in; used to say "Today" on a search result. */
  today: string;
  /** The day being listed (the list shows times only), or null for search results (which show dates). */
  day: string | null;
  /** Where "Show more" continues, or null when the day is complete. Always null for a search. */
  next: ReceiptCursor | null;
}) {
  const [items, setItems] = useState(receipts);
  const [cursor, setCursor] = useState(next);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [printing, setPrinting] = useState<TransactionSummary | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [error, setError] = useState<{ key: string; text: string } | null>(null);
  // A second tap while the first is being loaded must not start a second request.
  const busy = useRef(false);
  const moreBusy = useRef(false);

  async function reprint(key: string) {
    if (busy.current) return;
    busy.current = true;
    setLoadingKey(key);
    setError(null);
    try {
      const fresh = await reprintTransaction(key);
      if (fresh) setPrinting(fresh);
      else setError({ key, text: "That receipt could not be loaded. Search for it again." });
    } catch {
      setError({ key, text: "Couldn't reach the server. Check the connection and try again." });
    }
    busy.current = false;
    setLoadingKey(null);
  }

  async function showMore() {
    if (moreBusy.current || !cursor || !day) return;
    moreBusy.current = true;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await moreReceipts(day, cursor);
      if (res.ok) {
        // A receipt already on screen is never listed twice.
        setItems((have) => {
          const seen = new Set(have.map((r) => r.key));
          return [...have, ...res.receipts.filter((r) => !seen.has(r.key))];
        });
        setCursor(res.next);
      } else {
        setMoreError(true);
      }
    } catch {
      setMoreError(true);
    }
    moreBusy.current = false;
    setLoadingMore(false);
  }

  return (
    <>
      <ul className="flex flex-col gap-2">
        {items.map((t) => (
          <Tile
            key={t.key}
            t={t}
            when={day ? to12Hour(t.at) : `${t.date === today ? "Today" : friendlyDate(t.date)} ${to12Hour(t.at)}`}
            loading={loadingKey === t.key}
            disabled={loadingKey !== null}
            error={error?.key === t.key ? error.text : null}
            onReprint={() => void reprint(t.key)}
          />
        ))}
      </ul>

      {cursor && day && (
        <button
          type="button"
          onClick={() => void showMore()}
          disabled={loadingMore}
          className="h-12 w-full rounded-2xl border border-[#6D28D9] bg-white text-sm font-semibold text-[#4C1D95] disabled:opacity-60"
        >
          {loadingMore ? "Loading…" : "Show more"}
        </button>
      )}
      {moreError && (
        <p role="alert" className="rounded-xl border border-[#E8851C] bg-[#FFF4E5] px-3 py-2 text-[13px] font-medium text-[#4A2600]">
          Couldn&apos;t load more receipts. Check the connection and try again.
        </p>
      )}

      <Dialog open={printing !== null} onOpenChange={(o) => !o && setPrinting(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ReceiptIcon className="size-4" aria-hidden />
              Receipt {printing?.reference}
            </DialogTitle>
            <DialogDescription>
              {printing?.cancelled
                ? "This transaction was cancelled — the reprint is marked accordingly."
                : "Every line of the original transaction."}
            </DialogDescription>
          </DialogHeader>
          {printing && <ReceiptView receipt={printing} doneLabel="Close" onDone={() => setPrinting(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Tile({
  t,
  when,
  loading,
  disabled,
  error,
  onReprint,
}: {
  t: ReceiptTile;
  when: string;
  loading: boolean;
  disabled: boolean;
  error: string | null;
  onReprint: () => void;
}) {
  const [open, setOpen] = useState(false);
  const cancelled = Boolean(t.cancelled);
  const shown = open ? t.tiles : t.tiles.slice(0, SHOWN_LINES);
  const hidden = t.tiles.length - SHOWN_LINES;

  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-[#E1DAF0] bg-white p-3">
      <div className="flex items-start gap-3">
        <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {t.student.cardNumber ? (
            <span className="font-mono text-xl leading-6 font-bold">{t.student.cardNumber}</span>
          ) : (
            <span className="text-sm font-semibold text-[#5B5670]">No card no.</span>
          )}
          <span className="text-[13px] font-medium break-words text-[#3F3A55]">{t.student.name}</span>
        </p>
        <span className={`shrink-0 text-base leading-6 font-bold tabular-nums ${cancelled ? "text-[#7A1A12] line-through" : ""}`}>{t.total}</span>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-xs text-[#5B5670]">
            {when} · taken by {t.takenBy}
          </p>
          <p className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#5B5670]">{t.reference}</span>
            {t.lines.length > 1 && (
              <span className="rounded-full bg-[#F1EBFD] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#4C1D95]">
                {t.lines.length} lines
              </span>
            )}
            {cancelled && (
              <span className="flex items-center gap-1 rounded-full border border-[#C0362C] bg-[#FDE7E5] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#7A1A12]">
                <Ban className="size-3" aria-hidden />
                Cancelled
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onReprint}
          disabled={disabled}
          className="flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#6D28D9] bg-white px-4 text-[13px] font-semibold whitespace-nowrap text-[#4C1D95] disabled:opacity-60"
        >
          <Printer className="size-4" aria-hidden />
          {loading ? "Loading…" : "Reprint"}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-[#E8851C] bg-[#FFF4E5] px-3 py-2 text-[13px] font-medium text-[#4A2600]">
          {error}
        </p>
      )}

      {t.tiles.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-[#EFEAF8] pt-2">
          {shown.map((line, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] text-[#2B2640]">
              <span className="break-words">{line.text}</span>
              <ModeChip mode={line.mode} />
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-11 items-center gap-1 self-start rounded-xl px-2 text-[13px] font-semibold text-[#4C1D95]"
        >
          {open ? "Show fewer" : `+${hidden} more`}
          {open ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
        </button>
      )}
    </li>
  );
}

/** "Half month" / "No charge": a word as well as a colour. Nothing for a full month. */
function ModeChip({ mode }: { mode: TileLine["mode"] }) {
  if (mode === "HALF") {
    return <span className="rounded-full bg-[#F1EBFD] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#4C1D95]">Half month</span>;
  }
  if (mode === "NO_CHARGE") {
    return (
      <span className="flex items-center gap-1 rounded-full border border-[#2E9E5B] bg-[#D6F2DF] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#0B4A24]">
        <CheckCircle2 className="size-3" aria-hidden />
        No charge
      </span>
    );
  }
  return null;
}
