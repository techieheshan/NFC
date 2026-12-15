import "server-only";

import { db } from "@/lib/db";

/** "Generated … by …" for a print: Colombo time, and the person's Staff name or login. */
export async function printMeta(user: { id: string; username: string }) {
  const me = await db.user.findUnique({ where: { id: user.id }, select: { username: true, staff: { select: { name: true } } } });
  return {
    generatedText: new Date().toLocaleString("en-GB", { timeZone: "Asia/Colombo", dateStyle: "long", timeStyle: "short" }),
    generatedBy: me?.staff?.name ?? me?.username ?? user.username,
  };
}
