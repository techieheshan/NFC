import { notFound } from "next/navigation";

import { requireNavAccess } from "@/lib/authz";
import { hrefWith } from "@/lib/report-href";

import { pdSinhala } from "../../payment-details/print/fonts";
import { printMeta } from "../../_ui/print-meta";
import { loadNotPaid } from "../params";
import { NotPaidPrintView } from "./view";

export const metadata = { title: "Not paid (print)" };

/** The not-paid list as A4 sheets: the same guard, reading of the address and builder as the screen. */
export default async function NotPaidPrintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireNavAccess("/reports");
  if (user.role === "TEACHER") notFound();
  const { monthValue, courseId, teacherId, report, subtitle } = await loadNotPaid(await searchParams);
  return (
    <div className={pdSinhala.variable}>
      <NotPaidPrintView report={report} subtitle={subtitle} meta={await printMeta(user)} backHref={hrefWith("/reports/not-paid", { month: monthValue, courseId, teacherId })} />
    </div>
  );
}
