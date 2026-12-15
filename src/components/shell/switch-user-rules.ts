/** How many times one "Switch user" may sign out again while a request that was already in flight keeps putting the session cookie back. */
export const MAX_SIGN_OUTS = 8;

/** `?switched=N` on the sign-in screen: N is the number of sign-outs so far (1..MAX_SIGN_OUTS), or null when it is not a switch. */
export function switchedCount(raw: unknown): number | null {
  const n = Number(typeof raw === "string" ? raw : "");
  return Number.isInteger(n) && n >= 1 && n <= MAX_SIGN_OUTS ? n : null;
}

/**
 * Where the plain Sign out button sends the person. It is the same address "Switch user" uses for its first sign-out (`?switched=1`), on purpose:
 * the session cookie is renewed by every request that passes the proxy, and the page-data requests a screen starts when it opens (the menu's
 * prefetches) can answer AFTER the sign-out deleted the cookie and put it back. A plain `/login` would then send the person straight back into
 * the app, still signed in. With `?switched=1` the sign-in screen sees the session that came back, signs out again and checks quietly for a while.
 */
export const SIGN_OUT_LANDING = "/login?switched=1";
