import { normalizeCardUid } from "@/lib/card-uid";
import { db } from "@/lib/db";

/**
 * The one check for a UID about to become a staff card (rule 12: the same normalising as every other card path). Used by "Add card" and by
 * New user / Edit. NOT a server action: it answers whether a UID is a student's or already enrolled, so only code that has already
 * required ADMIN may call it.
 */
export async function checkNewStaffCardUid(raw: string): Promise<{ ok: true; uid: string } | { ok: false; error: string }> {
  const uid = normalizeCardUid(raw);
  if (!/^[0-9A-F]{4,32}$/.test(uid)) return { ok: false, error: "Tap the card, or type its UID (letters A to F and digits, 4 to 32 characters)." };
  if (await db.student.findFirst({ where: { cardUid: uid }, select: { id: true } })) return { ok: false, error: "That UID is a student's card. A student's card cannot be a staff card." };
  if (await db.staffCredential.findFirst({ where: { nfcUid: uid }, select: { id: true } })) return { ok: false, error: "That card is already enrolled (a revoked card cannot be used again)." };
  return { ok: true, uid };
}
