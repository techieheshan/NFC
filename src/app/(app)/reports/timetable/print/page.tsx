import { requireNavAccess } from "@/lib/authz";
import { hrefWith } from "@/lib/report-href";

import { pdSinhala } from "../../payment-details/print/fonts";
import { printMeta } from "../../_ui/print-meta";
import { loadTimetable } from "../params";
import { TimetablePrintView } from "./view";

export const metadata = { title: "Timetable (print)" };

/** The week as A4 landscape sheets: the same guard, reading of the address and builder as the screen. */
export default async function TimetablePrintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireNavAccess("/reports");
  const { today, anchor, askedTeacherId, report, subtitle } = await loadTimetable(user, await searchParams);
  const back = hrefWith("/reports/timetable", { date: anchor === today ? undefined : anchor, teacherId: askedTeacherId });
  return (
    <div className={pdSinhala.variable}>
      <TimetablePrintView report={report} subtitle={subtitle} meta={await printMeta(user)} backHref={back} />
    </div>
  );
}
