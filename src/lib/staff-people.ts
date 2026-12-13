import { displayName } from "@/lib/display-name";
import { splitSigners, type SignerUser } from "@/app/(app)/daily-summary/signer-lists";

/**
 * "Staff people" (board "Setup hub"): who can sign the day. Read-only, from the accounts that already exist — no new field.
 * What each login may sign is NOT decided here: it is `splitSigners` from the Daily Summary (rule 24), so this list and the
 * Daily Summary's own pickers cannot disagree (that rule looks at the LOGIN being active, so this does too).
 *
 * The list is the ADMIN / STAFF LOGINS (a login does not need a Staff record to sign), then the Staff records that have no login at all.
 */
export type LoginRecord = { id: string; username: string; role: string; active: boolean; staff: { name: string; phone: string | null; active: boolean } | null };
export type UnlinkedStaff = { id: number; name: string; phone: string | null; active: boolean };

export type StaffPerson = {
  key: string;
  name: string;
  phone: string | null;
  active: boolean;
  login: { username: string; role: string; active: boolean } | null;
  canPrepare: boolean;
  canCheck: boolean;
};

export function staffPeople(logins: readonly LoginRecord[], unlinked: readonly UnlinkedStaff[]): StaffPerson[] {
  const signerInput: SignerUser[] = logins.filter((l) => l.active).map((l) => ({ id: l.id, username: l.username, role: l.role, staff: l.staff ? { name: l.staff.name } : null }));
  const { prepared, checked } = splitSigners(signerInput);
  const prep = new Set(prepared.map((s) => s.id));
  const chk = new Set(checked.map((s) => s.id));

  const fromLogins: StaffPerson[] = logins
    .filter((l) => l.role === "ADMIN" || l.role === "STAFF")
    .map((l) => ({
      key: `u-${l.id}`,
      name: displayName(l),
      phone: l.staff?.phone ?? null,
      active: l.active && (l.staff?.active ?? true),
      login: { username: l.username, role: l.role, active: l.active },
      canPrepare: prep.has(l.id),
      canCheck: chk.has(l.id),
    }));
  const noLogin: StaffPerson[] = unlinked.map((s) => ({
    key: `s-${s.id}`,
    name: s.name,
    phone: s.phone,
    active: s.active,
    login: null,
    canPrepare: false,
    canCheck: false,
  }));

  return [...fromLogins, ...noLogin].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
}
