import Link from "next/link";
import { ChevronRight, KeyRound } from "lucide-react";

import { requireNavAccess } from "@/lib/authz";
import { getAllSettings } from "@/lib/settings";

import { SettingsScreen } from "./settings-screen";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  // ADMIN only, from the nav config. Every write action re-checks it.
  const user = await requireNavAccess("/settings");

  const rows = await getAllSettings();
  // Another screen may link to one group (`?open=payslip`); anything else is ignored.
  const { open } = await searchParams;

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-xl font-semibold">Settings</h1>
      <SettingsScreen rows={rows} open={typeof open === "string" ? open : undefined} />

      {/* Your own password lives here, not on the top bar: the terminal's
          header is touched all day and a stray tap must not land on a password
          screen. Changing someone ELSE's password is User Roles; a forced
          change still routes to the same page on its own. */}
      <Link href="/change-password" className="focus-visible:ring-ring flex min-h-14 items-center gap-3 rounded-xl border px-3 py-2 focus-visible:ring-2 focus-visible:outline-none">
        <KeyRound className="text-primary size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Change my password</span>
          <span className="text-muted-foreground block text-xs">{user.username}</span>
        </span>
        <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </Link>
    </div>
  );
}
