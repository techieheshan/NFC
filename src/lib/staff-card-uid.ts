import type { Prisma } from "@prisma/client";

import { colomboNow } from "@/lib/colombo-time";
import { normalizeCardUid } from "@/lib/card-uid";
import { db } from "@/lib/db";

/**
 * The one check for a UID about to become a staff card (rule 12: the same normalising as every other card path). Used by "Add card" and by
 * New user / Edit. NOT a server action: it answers whether a UID is a student's or already enrolled, so only code that has already
 * required ADMIN may call it.
 *
 * A card that was REVOKED may be given out again (decided 15 Dec 2026: a lost card that turns up, or a card handed to someone else). Its UID
 * is unique and a credential is never deleted, so it is the same row brought back: `reuse` says which one.
 */
export type CardCheck =
  | { ok: true; uid: string; reuse: { id: number; userId: string; reason: string | null } | null }
  | { ok: false; error: string };

export async function checkNewStaffCardUid(raw: string): Promise<CardCheck> {
  const uid = normalizeCardUid(raw);
  if (!/^[0-9A-F]{4,32}$/.test(uid)) return { ok: false, error: "Tap the card, or type its UID (letters A to F and digits, 4 to 32 characters)." };
  if (await db.student.findFirst({ where: { cardUid: uid }, select: { id: true } })) return { ok: false, error: "That UID is a student's card. A student's card cannot be a staff card." };
  const existing = await db.staffCredential.findFirst({ where: { nfcUid: uid }, select: { id: true, userId: true, revokedAt: true, revokeReason: true } });
  if (existing && !existing.revokedAt) return { ok: false, error: "That card is already given to someone." };
  return { ok: true, uid, reuse: existing ? { id: existing.id, userId: existing.userId, reason: existing.revokeReason } : null };
}

/**
 * Write the card for `userId`: a new credential, or the revoked one brought back. Bringing one back signs its PREVIOUS holder out
 * everywhere (their tokenVersion moves on), because a quick session that began before the revoke would otherwise come alive again with
 * the card. It must run in the same transaction as the check's result is used, and after the check.
 */
export async function giveStaffCard(tx: Prisma.TransactionClient, check: Extract<CardCheck, { ok: true }>, userId: string, adminId: string, label: string | null = null) {
  if (!check.reuse) {
    // `label` is only ever sent by a screen from before the label box was removed; it is still honoured.
    await tx.staffCredential.create({ data: { userId, kind: "NFC", nfcUid: check.uid, label, createdById: adminId } });
    return;
  }
  const back = await tx.staffCredential.updateMany({
    where: { id: check.reuse.id, revokedAt: { not: null } },
    data: {
      userId,
      createdById: adminId,
      createdAt: new Date(),
      revokedAt: null,
      revokedById: null,
      revokeReason: null,
      lastUsedAt: null,
      label: label ?? `Added again ${colomboNow().date}${check.reuse.reason ? `; it had been removed: ${check.reuse.reason}` : ""}`.slice(0, 200),
    },
  });
  if (back.count !== 1) throw new Error("That card is already given to someone.");
  await tx.user.update({ where: { id: check.reuse.userId }, data: { tokenVersion: { increment: 1 } } });
}
