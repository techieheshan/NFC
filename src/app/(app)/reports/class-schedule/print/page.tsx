import { requireNavAccess } from "@/lib/authz";
import { hrefWith } from "@/lib/report-href";

import { pdSinhala } from "../../payment-details/print/fonts";
import { printMeta } from "../../_ui/print-meta";
import { loadClassSchedule } from "../params";
import { SchedulePrintView } from "./view";

export const metadata = { title: "Class schedule (print)" };

/** The class schedule as A4 sheets: the same guard, reading of the address and builder as the screen. */
export default async function ClassSchedulePrintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireNavAccess("/reports");
  const { teacherId, day, report, subtitle } = await loadClassSchedule(user, await searchParams);
  return (
    <div className={pdSinhala.variable}>
      <SchedulePrintView report={report} subtitle={subtitle} meta={await printMeta(user)} backHref={hrefWith("/reports/class-schedule", { teacherId, day })} />
    </div>
  );
}
