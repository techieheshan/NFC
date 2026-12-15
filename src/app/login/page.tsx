import { AuthError, CredentialsSignin } from "next-auth";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth, signIn } from "@/auth";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db } from "@/lib/db";
import { registerTerminalOnPasswordLogin } from "@/lib/quick-login";
import { firstHop, PASSWORD_NEEDED_TEXT, TERMINAL_COOKIE } from "@/lib/quick-login-rules";
import { getToggle } from "@/lib/settings";

import { MAX_SIGN_OUTS, switchedCount } from "@/components/shell/switch-user-rules";

import { LoginHeader } from "./login-header";
import { SettleSignOut } from "./settle-sign-out";

export const metadata = { title: "Sign in" };

/** Small bubbles rising behind the form: where they start across the width, how big, how long one rise takes, and how far into it they begin. */
const BUBBLES = [
  { left: "8%", size: 10, seconds: 8, delay: 1 },
  { left: "20%", size: 16, seconds: 11, delay: 6 },
  { left: "33%", size: 8, seconds: 9, delay: 3 },
  { left: "47%", size: 14, seconds: 12, delay: 8 },
  { left: "58%", size: 9, seconds: 8, delay: 5 },
  { left: "70%", size: 18, seconds: 13, delay: 2 },
  { left: "82%", size: 11, seconds: 10, delay: 7 },
  { left: "92%", size: 7, seconds: 9, delay: 4 },
];

/** The username of a refused sign-in, so the box is not emptied. A short-lived cookie, not the URL: a password typed into the wrong box must not reach a log. */
const NAME_COOKIE = "xenon-sign-in-name";

async function login(formData: FormData) {
  "use server";

  const username = String(formData.get("username") ?? "");
  try {
    await signIn("credentials", { username, password: String(formData.get("password") ?? ""), redirect: false });
  } catch (error) {
    // A successful signIn throws NEXT_REDIRECT, which must be rethrown.
    if (error instanceof AuthError) {
      (await cookies()).set(NAME_COOKIE, username.slice(0, 64), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/login", maxAge: 60 });
      // A locked account carries the Colombo time the lock lifts, so the page
      // can say something true instead of "wrong password".
      const code = error instanceof CredentialsSignin ? error.code : "";
      if (typeof code === "string" && code.startsWith("locked:")) {
        redirect(`/login?locked=${encodeURIComponent(code.slice("locked:".length))}`);
      }
      redirect("/login?error=1");
    }
    throw error;
  }

  (await cookies()).set(NAME_COOKIE, "", { path: "/login", maxAge: 0 });

  // A good PASSWORD sign-in makes this device a registered terminal for staff card sign-in (only while the feature is on) and resets the
  // terminal's quick sign-in count. A failure here must never stop a person from signing in with a password they typed correctly.
  try {
    const user = await db.user.findUnique({ where: { username }, select: { id: true } });
    if (user) {
      const jar = await cookies();
      const h = await headers();
      const { newToken } = await registerTerminalOnPasswordLogin({
        terminalToken: jar.get(TERMINAL_COOKIE)?.value ?? null,
        userId: user.id,
        ip: firstHop(h.get("x-forwarded-for")),
        userAgent: h.get("user-agent"),
      });
      if (newToken) {
        jar.set(TERMINAL_COOKIE, newToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 400 });
      }
    }
  } catch (e) {
    console.error("terminal registration failed", e instanceof Error ? e.message : e);
  }
  redirect("/");
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  // The authoritative "are you actually signed in" check — it runs the Node jwt
  // callback, so a revoked or deactivated session lands on the form instead of
  // being bounced to a page that would bounce it straight back here.
  const session = await auth();
  const params = await searchParams;
  if (session?.user) {
    // Right after "Switch user" a session that is still here is the previous person's, renewed by a request that was in flight: sign out
    // again (a few times at most) instead of sending the NEXT person into it.
    // The "password needed" screen (/login?pw=1&u=…) is only ever reached from the card panel, so a session there is the previous person's too.
    const afterSwitch = switchedCount(params.switched) !== null || "pw" in params;
    const n = switchedCount(params.switched) ?? 0;
    if (afterSwitch && n < MAX_SIGN_OUTS) {
      return (
        <div className="flex min-h-screen items-center justify-center px-4 py-12">
          <div className="w-full max-w-sm"><SettleSignOut attempt={n} active passwordFor={typeof params.u === "string" ? params.u : undefined} /></div>
        </div>
      );
    }
    redirect(session.user.mustChangePassword ? "/change-password" : "/");
  }

  const failed = "error" in params;
  const lockedUntil = typeof params.locked === "string" ? params.locked : null;
  const revoked = "revoked" in params;
  const passwordNeeded = "pw" in params;
  // Card sign-in is signalled by rings round the logo, never by words: they show only while the feature is on, this device has signed in
  // with a password once (a password sign-in makes it a registered terminal), and a password is not being asked for.
  const quickOn = await getToggle("quick_login_enabled");
  const armed = quickOn && Boolean((await cookies()).get(TERMINAL_COOKIE)?.value) && !passwordNeeded;
  const prefill = typeof params.u === "string" ? params.u.slice(0, 64) : "";
  const refusedName = failed || lockedUntil ? ((await cookies()).get(NAME_COOKIE)?.value ?? "") : "";
  const passwordChanged = "changed" in params;

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12"
      style={{ background: "linear-gradient(#6b21b8, #a45be6)" }}
    >
      {/* Two big glows drifting and a few small bubbles rising, behind the card: plain rgba and transform, so an old Chrome draws them too.
          They always move; the card-reader rings round the logo are what mean "a card works" (see globals.css). */}
      <div aria-hidden className="xenon-drift pointer-events-none absolute -top-16 -left-16 size-64 rounded-full" style={{ background: "rgba(255,255,255,0.12)" }} />
      <div aria-hidden className="xenon-drift pointer-events-none absolute -right-20 -bottom-20 size-72 rounded-full" style={{ background: "rgba(255,255,255,0.1)", animationDelay: "-4s" }} />
      {BUBBLES.map((b, i) => (
        <span
          key={i}
          aria-hidden
          className="xenon-bubble pointer-events-none absolute rounded-full"
          style={{ left: b.left, bottom: -24, width: b.size, height: b.size, background: "rgba(255,255,255,0.28)", animationDuration: `${b.seconds}s`, animationDelay: `-${b.delay}s` }}
        />
      ))}
      <div className="relative w-full max-w-sm">
        <LoginHeader armed={armed} />

        {(switchedCount(params.switched) !== null || passwordNeeded) && <SettleSignOut attempt={switchedCount(params.switched) ?? 0} active={false} passwordFor={passwordNeeded ? prefill : undefined} />}

        <form action={login} className="xenon-rise-late bg-card space-y-4 rounded-3xl p-6 shadow-2xl">
          {lockedUntil ? (
            <p
              role="alert"
              className="border-destructive bg-destructive-soft text-destructive rounded-md border px-3 py-2 text-sm"
            >
              Too many attempts — try again after {lockedUntil}.
            </p>
          ) : failed ? (
            <p
              role="alert"
              className="border-destructive bg-destructive-soft text-destructive rounded-md border px-3 py-2 text-sm"
            >
              Incorrect username or password.
            </p>
          ) : passwordNeeded ? (
            <p role="status" className="bg-secondary text-secondary-foreground rounded-md px-3 py-2 text-sm">
              {PASSWORD_NEEDED_TEXT}
            </p>
          ) : revoked ? (
            <p
              role="alert"
              className="bg-secondary text-secondary-foreground rounded-md px-3 py-2 text-sm"
            >
              Your session has ended. Sign in again.
            </p>
          ) : passwordChanged ? (
            <p className="bg-secondary text-secondary-foreground rounded-md px-3 py-2 text-sm">
              Password changed. Sign in with the new one.
            </p>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              defaultValue={prefill || refusedName}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <PasswordField autoFocus={(passwordNeeded && prefill !== "") || refusedName !== ""} />
          </div>

          <Button type="submit" className="h-12 w-full text-base">
            Sign in
          </Button>
        </form>
        <p className="mt-5 text-center text-sm" style={{ color: "rgba(255,255,255,0.9)" }}>Forgot your password? Ask the admin.</p>
      </div>
    </div>
  );
}
