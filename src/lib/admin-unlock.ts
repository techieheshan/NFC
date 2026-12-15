/**
 * The note an admin's "Unlock now" leaves in the existing sign-in audit trail (QuickLoginEvent) — no new table. The row's `userId` is the
 * person who was unlocked, `note` names the admin. Outcome SUCCESS is used on purpose: the card rate limiter counts only NOT-SUCCESS rows, so
 * an unlock can never count as a refused tap. The Staff cards screen shows such a row as "Unlocked by <admin>" instead of as a sign-in.
 */
const PREFIX = "ADMIN_UNLOCK by ";

export function unlockNote(adminId: string): string {
  return `${PREFIX}${adminId}`;
}

/** The admin's id when this note is an unlock record, else null. */
export function parseUnlockNote(note: string | null | undefined): string | null {
  return note && note.startsWith(PREFIX) && note.length > PREFIX.length ? note.slice(PREFIX.length) : null;
}

/** An account can be unlocked by someone else only: never your own (a locked admin asks another admin). */
export function canUnlock(actorId: string, targetId: string): boolean {
  return actorId !== targetId;
}
