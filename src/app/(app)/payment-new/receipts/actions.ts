"use server";

import { parseCursor, parseDay, receiptsForDay, type ReceiptCursor, type ReceiptTile } from "@/lib/receipt-lookup";

import { requirePaymentNewAction } from "../access";

/**
 * "Show more" on the day list: the next page of one day's receipts. READ-ONLY. This is its own HTTP
 * endpoint, so it takes the same guard as the page (AGENTS rule 10), then checks what the browser
 * sent: the day must be a real calendar day and the cursor must be exactly one the server gave out.
 * Anything else answers `ok: false` and reads nothing.
 */
export async function moreReceipts(
  day: string,
  cursor: ReceiptCursor,
): Promise<{ ok: true; receipts: ReceiptTile[]; next: ReceiptCursor | null } | { ok: false }> {
  await requirePaymentNewAction();

  const safeDay = parseDay(day);
  const safeCursor = parseCursor(cursor);
  if (!safeDay || !safeCursor) return { ok: false };

  const page = await receiptsForDay(safeDay, safeCursor);
  return { ok: true, ...page };
}
