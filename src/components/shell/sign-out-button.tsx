import { LogOut } from "lucide-react";

import { signOut } from "@/auth";
import { Button } from "@/components/ui/button";

import { SignOutGuard } from "./sign-out-guard";
import { SIGN_OUT_LANDING } from "./switch-user-rules";

/**
 * A plain <form> posting to a server action — it still works if JS hasn't
 * hydrated yet (which on the terminal is the common case). Once hydrated, the
 * guard warns when marks have not been sent yet (see `SignOutGuard`).
 */
export function SignOutButton() {
  return (
    <SignOutGuard
      action={async () => {
        "use server";
        await signOut({ redirectTo: SIGN_OUT_LANDING });
      }}
    >
      <Button type="submit" variant="ghost" size="sm" className="min-h-11 min-w-11 gap-2">
        <LogOut className="size-4" aria-hidden />
        <span className="hidden sm:inline">Sign out</span>
        <span className="sr-only sm:hidden">Sign out</span>
      </Button>
    </SignOutGuard>
  );
}
