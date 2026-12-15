import { redirect } from "next/navigation";

import { requireNavAccess } from "@/lib/authz";

import { findHref } from "../search/links";

export default async function Page() {
  // The student list is Search's "Find a student"; this address is only kept so an old link still lands somewhere useful.
  await requireNavAccess("/students");
  redirect(findHref({}));
}
