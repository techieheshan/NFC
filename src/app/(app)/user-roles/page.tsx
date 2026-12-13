import { requireNavAccess } from "@/lib/authz";

import { listUsers } from "./actions";
import { listStaffCards } from "./staff-card-actions";
import { StaffCardsScreen } from "./staff-cards-screen";
import { UsersScreen } from "./users-screen";

export const metadata = { title: "User Roles" };

export default async function UserRolesPage() {
  // ADMIN only, from the nav config. `listUsers` and `listStaffCards` re-check it independently.
  await requireNavAccess("/user-roles");

  const [users, cards] = await Promise.all([listUsers(), listStaffCards()]);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <UsersScreen users={users} />
      <section aria-label="Card sign-in" className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Card sign-in</h2>
          <p className="text-muted-foreground mt-1 text-sm">Optional. Staff can tap a card or scan a QR instead of typing a password.</p>
        </div>
        <StaffCardsScreen view={cards} />
      </section>
    </div>
  );
}
