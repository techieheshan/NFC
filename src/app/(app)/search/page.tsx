import { requireNavAccess } from "@/lib/authz";
import { findFilterOptions, findStudents, parseFindParams } from "@/lib/find-students";
import { currentColomboMonth } from "@/lib/report-not-paid";

import { resolveCard } from "./actions";
import { FindView } from "./find-view";
import { PaymentsSearchPage } from "./payments-tab";
import { SearchStart } from "./search-start";

export const metadata = { title: "Search" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Search (ADMIN + STAFF, from the nav config; read-only).
 *   /search                  Start: tap a card, scan a QR, or "Name or number"
 *   /search?view=find&…      Find a student: forgiving name search, filters, the month status chip
 *   /search?tab=payments&…   the Payments search, unchanged (the page as it was, `payments-tab.tsx`)
 * An old Students-tab address (`?tab=students&name=…` or `card=…`) opens Find with what it asked for.
 */
export default async function SearchPage(props: PageProps<"/search">) {
  await requireNavAccess("/search");
  const params = await props.searchParams;

  if (first(params.tab) === "payments") return await PaymentsSearchPage(props);

  const oldStudentsTab = first(params.tab) === "students";
  if (first(params.view) !== "find" && !oldStudentsTab) return <SearchStart resolveCard={resolveCard} />;

  const raw = oldStudentsTab
    ? { q: first(params.name) ?? first(params.card) ?? first(params.nic), school: first(params.school), year: first(params.gradeId) }
    : params;
  const { show, ...filters } = parseFindParams(raw);
  const [result, options] = await Promise.all([findStudents(filters, show), findFilterOptions()]);
  const { year, month } = currentColomboMonth();

  // the validated values, never the raw address, are what the links and the form carry on
  const echo = {
    q: filters.q,
    school: filters.school,
    year: filters.gradeId ? String(filters.gradeId) : undefined,
    course: filters.courseId ? String(filters.courseId) : undefined,
    status: filters.status,
  };
  return <FindView params={echo} filters={filters} result={result} options={options} show={show} monthLabel={`${MONTHS[month - 1]} ${year}`} />;
}
