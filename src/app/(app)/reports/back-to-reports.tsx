import Link from "next/link";

import { Button } from "@/components/ui/button";

/** The way back to the Reports tiles. */
export function BackToReports() {
  return (
    <Button asChild variant="ghost" className="-ml-3 h-11 px-3">
      <Link href="/reports">&larr; Reports</Link>
    </Button>
  );
}
