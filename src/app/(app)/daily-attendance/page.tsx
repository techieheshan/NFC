import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";

import { loadDailyAttendance } from "./actions";
import { AttendanceReportScreen } from "./attendance-report-screen";
import { DateStrip } from "./date-strip";

export const metadata = { title: "Daily Attendance" };

function toStr(v: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw && raw !== "" ? raw : undefined;
}

export default async function DailyAttendancePage({
  searchParams,
}: PageProps<"/daily-attendance">) {
  // ADMIN, STAFF and TEACHER may all reach this; the action scopes a teacher
  // to their own courses.
  await requireNavAccess("/daily-attendance");

  const params = await searchParams;
  const today = colomboNow().date;
  const date = toStr(params.date) ?? today;

  const report = await loadDailyAttendance(date);

  return <AttendanceReportScreen report={report} filterUi={<DateStrip date={report.date} today={today} />} />;
}
