import type { ReactNode } from "react";

import type { Placement } from "@/lib/paginate";
import type { StudentListReport, StudentListRow } from "@/lib/report-student-list";
import { courseGroups, courseTitle, type CourseGroup } from "@/lib/student-list-view";

/**
 * The blocks of the Student list print, in the look of Payment details: purple band, total boxes, a summary by course,
 * then every course's students. It shows the rows and totals the screen was given and works out no payment itself.
 * Pure (no hooks), so the tests render it with renderToStaticMarkup.
 */
export type PrintBlock = { id: string; table: boolean; render: (slice?: Placement) => ReactNode };
export type PrintMeta = { generatedText: string; generatedBy: string };

const STATUS: Record<StudentListRow["status"], { label: string; cls: string }> = {
  paid: { label: "Paid", cls: "c-paid" },
  "not-paid": { label: "Not paid", cls: "c-notpaid" },
  free: { label: "Free", cls: "c-free" },
};

const slice = <T,>(list: readonly T[], s?: Placement) => (s?.rowStart === undefined ? list : list.slice(s.rowStart, s.rowEnd));
const isLast = (s?: Placement) => s?.last !== false;

/** Column widths add up to MEASURE_W (729), so a row measured at that width cannot wrap more on paper. */
const SUM_COLS = [231, 150, 62, 48, 62, 44, 132];
const ROW_COLS = [36, 383, 200, 110];
export const COLUMN_SETS = { SUM_COLS, ROW_COLS };
const cols = (w: number[]) => <colgroup>{w.map((x, i) => <col key={i} style={{ width: x }} />)}</colgroup>;

const Bar = ({ g }: { g: CourseGroup }) => (
  <div className="bar">
    <i className="bp" style={{ width: `${(g.paid / g.total) * 100}%` }} />
    <i className="bn" style={{ width: `${(g.notPaid / g.total) * 100}%` }} />
    <i className="bf" style={{ width: `${(g.free / g.total) * 100}%` }} />
  </div>
);

function cover(report: StudentListReport, teachers: Record<number, string>, meta: PrintMeta): PrintBlock[] {
  const t = report.totals;
  // Not the report's "All courses (38)": a course with nobody enrolled is counted there but has nothing on paper.
  const names = [...new Set(courseGroups(report.rows).map((g) => teachers[g.courseId]))];
  const about = report.course
    ? `${report.course.name} · ${report.course.teacher}`
    : names.length === 1 && names[0]
      ? `${names[0]} · all courses`
      : "All courses";
  const blocks: PrintBlock[] = [
    {
      id: "band", table: false,
      render: () => (
        <div className="sl-sec">
          <div className="sl-band">
            <div><h1>Student list</h1><div className="sub">{report.label} · {about}</div></div>
            <div className="logo">XENON INSTITUTE</div>
          </div>
        </div>
      ),
    },
    {
      id: "kpis", table: false,
      render: () => (
        <div className="sl-sec sl-kpis">
          <div className="sl-kpi k1"><span>Registered</span><b>{t.registered}</b></div>
          <div className="sl-kpi k2"><span>Paid</span><b>{t.paid}</b></div>
          <div className="sl-kpi k3"><span>Not paid</span><b>{t.notPaid}</b></div>
          <div className="sl-kpi k4"><span>Free</span><b>{t.free}</b></div>
        </div>
      ),
    },
    {
      id: "generated", table: false,
      render: () => (
        <div className="sl-sec">
          {!t.reconciles && <p className="sl-note red">TOTALS DO NOT RECONCILE</p>}
          <p className="sl-meta">
            By billing month: a fee for {report.label} counts however late it was taken. Generated {meta.generatedText} (Colombo time)
            by {meta.generatedBy}.
          </p>
        </div>
      ),
    },
  ];
  if (!report.allCourses || report.rows.length === 0) return blocks;

  const groups = courseGroups(report.rows);
  blocks.push({
    id: "summary", table: true,
    render: (s) => (
      <div className="sl-sec">
        {s?.continued ? <div className="sl-cont">Summary by course (continued)</div> : <div className="sl-h3">Summary by course</div>}
        <table className="sl-table">
          {cols(SUM_COLS)}
          <thead data-part="thead">
            <tr><th>Course</th><th>Teacher</th><th className="num">Students</th><th className="num">Paid</th><th className="num">Not paid</th><th className="num">Free</th><th></th></tr>
          </thead>
          <tbody>
            {slice(groups, s).map((g) => (
              <tr key={g.courseId} data-row>
                <td className="nm">{courseTitle(g.course, teachers[g.courseId])}</td>
                <td>{teachers[g.courseId] ?? ""}</td>
                <td className="num tt">{g.total}</td>
                <td className="num">{g.paid}</td>
                <td className={`num ${g.notPaid > 0 ? "owe" : "dim"}`}>{g.notPaid}</td>
                <td className="num">{g.free}</td>
                <td><Bar g={g} /></td>
              </tr>
            ))}
          </tbody>
          {isLast(s) && (
            <tfoot>
              <tr><td colSpan={2}>Total</td><td className="num">{t.registered}</td><td className="num">{t.paid}</td><td className="num">{t.notPaid}</td><td className="num">{t.free}</td><td></td></tr>
            </tfoot>
          )}
        </table>
      </div>
    ),
  });
  return blocks;
}

/** One course's students. The course heading is part of the table block, so it can never sit alone at a page foot. */
function courseBlock(g: CourseGroup, rows: StudentListRow[], teacher: string | undefined): PrintBlock {
  const title = courseTitle(g.course, teacher);
  return {
    id: `course-${g.courseId}`, table: true,
    render: (s) => (
      <div className="sl-sec">
        {s?.continued ? (
          <div className="sl-cont">{title} (continued)</div>
        ) : (
          <div className="sl-course">
            <div><h2>{title}</h2>{teacher && <div className="who">{teacher}</div>}</div>
            <div className="tots">
              <span>Students <b>{g.total}</b></span><span>Paid <b>{g.paid}</b></span><span>Not paid <b>{g.notPaid}</b></span><span>Free <b>{g.free}</b></span>
            </div>
          </div>
        )}
        <table className="sl-table">
          {cols(ROW_COLS)}
          <thead data-part="thead">
            <tr><th>#</th><th>Student</th><th>Card number</th><th>Status</th></tr>
          </thead>
          <tbody>
            {slice(rows, s).map((r, i) => (
              <tr key={r.studentId} data-row className={(s?.rowStart ?? 0) % 2 === i % 2 ? "b0" : "b1"}>
                <td className="n">{(s?.rowStart ?? 0) + i + 1}</td>
                <td className="nm">{r.name}</td>
                <td className="card">{r.cardNumber ?? "—"}</td>
                <td><span className={`chip ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  };
}

/** The cover (with the summary by course) is one segment; the students start on a fresh sheet after it. */
export function makeSegments(report: StudentListReport, teachers: Record<number, string>, meta: PrintMeta): PrintBlock[][] {
  const courses = courseGroups(report.rows).map((g) => courseBlock(g, report.rows.filter((r) => r.courseId === g.courseId), teachers[g.courseId]));
  const top = cover(report, teachers, meta);
  if (report.rows.length === 0) return [[...top, { id: "empty", table: false, render: () => <div className="sl-sec sl-empty">Nobody is actively enrolled.</div> }]];
  return report.allCourses ? [top, courses] : [[...top, ...courses]];
}

export const footerText = (label: string) => `Xenon Institute · Student list · ${label}`;
