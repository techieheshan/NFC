import Link from "next/link";

import { SelectBox } from "@/components/form-boxes";
import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { courseDisplayName } from "@/lib/course-name";
import { db } from "@/lib/db";
import { getInstituteSharePresets } from "@/lib/settings";

import { createCourse, setCourseActive, updateCourse } from "./actions";
import {
  CourseManager,
  type CourseOptions,
  type CourseRow,
} from "./course-manager";

export const metadata = { title: "Classes / Courses" };


/** Prisma Decimal -> fixed 2dp string for display and number inputs. */
function money(value: unknown): string {
  return Number(String(value)).toFixed(2);
}

function toId(value: string | string[] | undefined): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  return raw && Number.isInteger(n) && n > 0 ? n : undefined;
}

export default async function CoursesPage({
  searchParams,
}: PageProps<"/admin/courses">) {
  await requireNavAccess("/admin/courses");

  const params = await searchParams;
  const teacherFilter = toId(params.teacher);
  const gradeFilter = toId(params.grade);

  const [courses, teachers, subjects, grades, streams, classTypes, sharePresets] =
    await Promise.all([
      db.course.findMany({
        where: {
          ...(teacherFilter ? { teacherId: teacherFilter } : {}),
          ...(gradeFilter ? { gradeId: gradeFilter } : {}),
        },
        include: {
          teacher: { select: { name: true } },
          subject: { select: { label: true } },
          grade: { select: { label: true } },
          stream: { select: { label: true } },
          classType: { select: { label: true } },
        },
        orderBy: [{ active: "desc" }, { id: "desc" }],
      }),
      db.teacher.findMany({
        where: { active: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      db.subject.findMany({
        where: { active: true },
        select: { id: true, label: true },
        orderBy: { label: "asc" },
      }),
      db.grade.findMany({
        where: { active: true },
        select: { id: true, label: true },
        orderBy: { label: "asc" },
      }),
      db.stream.findMany({
        where: { active: true },
        select: { id: true, label: true },
        orderBy: { label: "asc" },
      }),
      db.classType.findMany({
        where: { active: true },
        select: { id: true, label: true },
        orderBy: { label: "asc" },
      }),
      getInstituteSharePresets(),
    ]);

  const rows: CourseRow[] = courses.map((c) => ({
    id: c.id,
    name: c.name,
    displayName: courseDisplayName(c),
    teacherId: c.teacherId,
    subjectId: c.subjectId,
    gradeId: c.gradeId,
    streamId: c.streamId,
    classTypeId: c.classTypeId,
    teacher: c.teacher.name,
    subject: c.subject.label,
    grade: c.grade.label,
    stream: c.stream.label,
    classType: c.classType.label,
    defaultFee: money(c.defaultFee),
    instituteSharePercent: money(c.instituteSharePercent),
    instituteFee: money(c.instituteFee),
    active: c.active,
  }));

  const options: CourseOptions = {
    teachers: teachers.map((t) => ({ id: t.id, label: t.name })),
    subjects,
    grades,
    streams,
    classTypes,
  };

  const filtered = teacherFilter !== undefined || gradeFilter !== undefined;

  /* Plain GET form — filtering needs no client JS. */
  const filters = (
    <form
      method="get"
      className="bg-muted grid grid-cols-1 items-end gap-3 rounded-xl border p-3 sm:grid-cols-2"
    >
      <SelectBox
        name="teacher" label="Teacher" icon="teacher" defaultValue={String(teacherFilter ?? "")}
        options={[{ value: "", label: "All teachers" }, ...teachers.map((t) => ({ value: String(t.id), label: t.name }))]}
      />
      <SelectBox
        name="grade" label="Grade" defaultValue={String(gradeFilter ?? "")}
        options={[{ value: "", label: "All grades" }, ...grades.map((g) => ({ value: String(g.id), label: g.label }))]}
      />

      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" className="h-11 flex-1">
          Filter
        </Button>
        {filtered && (
          <Button asChild variant="outline" className="h-11 flex-1 bg-white">
            <Link href="/admin/courses">Clear</Link>
          </Button>
        )}
      </div>
    </form>
  );

  return (
    <CourseManager
      rows={rows}
      options={options}
      sharePresets={sharePresets}
      filters={filters}
      createAction={createCourse}
      updateAction={updateCourse}
      toggleAction={setCourseActive}
    />
  );
}
