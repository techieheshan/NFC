import { requireNavAccess } from "@/lib/authz";

import { listUsers } from "./actions";
import { listStaffCards } from "./staff-card-actions";
import { StaffCardsScreen } from "./staff-cards-screen";
import { UsersScreen } from "./users-screen";

export const metadata = { title: "User Roles" };

const JUMPS = [
  { href: "#logins", label: "Logins" },
  { href: "#cards", label: "Cards" },
  { href: "#terminals", label: "Terminals" },
  { href: "#recent", label: "Recent" },
];

export default async function UserRolesPage() {
  // ADMIN only, from the nav config. `listUsers` and `listStaffCards` re-check it independently.
  await requireNavAccess("/user-roles");

  const [users, cards] = await Promise.all([listUsers(), listStaffCards()]);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {/* Jump links: this page is long on a phone. Plain anchors, no script. */}
      <nav aria-label="On this page" className="grid grid-cols-4 gap-1.5">
        {JUMPS.map((j) => (
          <a
            key={j.href}
            href={j.href}
            className="focus-visible:ring-ring flex min-h-11 items-center justify-center rounded-full border bg-white px-1 text-[13px] font-medium focus-visible:ring-2 focus-visible:outline-none"
          >
            {j.label}
          </a>
        ))}
      </nav>
      <UsersScreen users={users} />
      <StaffCardsScreen view={cards} />
    </div>
  );
}
