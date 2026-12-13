"use client";

import { courseTitle, studentListHref, type ShowFilter } from "@/lib/student-list-view";

import { Choices, MonthSheet, Sheet, Trigger } from "../_ui/pickers";

/*
 * Month, teacher and course for the Student list, on the report pages' own sheets (see ../_ui/pickers).
 */

type Where = { month: string; courseId?: number; teacherId?: number; show: ShowFilter };

/** The month between the two arrows: tap it for a year of months. */
export function MonthPicker({ year, month, label, courseId, teacherId, show }: Omit<Where, "month"> & { year: number; month: number; label: string }) {
  return (
    <MonthSheet year={year} month={month} label={label} sub="Billing month" hint="The month the fee is for." hrefFor={(key) => studentListHref({ month: key, courseId, teacherId, show })} />
  );
}

export function TeacherPicker({ teachers, teacherId, month, show }: { teachers: { id: number; name: string }[]; teacherId?: number; month: string; show: ShowFilter }) {
  return (
    <Sheet title="Choose a teacher" hint="Shows that teacher's courses." trigger={<Trigger icon="teacher" label="Teacher" value={teachers.find((t) => t.id === teacherId)?.name ?? "All teachers"} />}>
      {(close) => (
        <Choices
          options={teachers.map((t) => ({ id: t.id, title: t.name }))}
          chosen={teacherId}
          allLabel="All teachers"
          href={(id) => studentListHref({ month, teacherId: id, show })}
          close={close}
        />
      )}
    </Sheet>
  );
}

export function CoursePicker({ courses, courseId, teacherId, month, show }: { courses: { id: number; name: string; teacher: string }[]; courseId?: number; teacherId?: number; month: string; show: ShowFilter }) {
  const options = courses.map((c) => ({ id: c.id, title: courseTitle(c.name, c.teacher), sub: c.teacher }));
  return (
    <Sheet title="Choose a course" hint="Shows that course's students." trigger={<Trigger icon="course" label="Course" value={options.find((o) => o.id === courseId)?.title ?? "All courses"} />}>
      {(close) => (
        <Choices options={options} chosen={courseId} allLabel="All courses" href={(id) => studentListHref({ month, courseId: id, teacherId, show })} close={close} />
      )}
    </Sheet>
  );
}
