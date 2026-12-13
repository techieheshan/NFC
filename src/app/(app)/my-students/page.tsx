import { Phone, Search, User } from "lucide-react";
import Link from "next/link";

import { requireNavAccess } from "@/lib/authz";
import { colomboNow } from "@/lib/colombo-time";
import { db } from "@/lib/db";
import { loadMyStudents } from "@/lib/my-students";
import { monthShort, parseShow, rosterMeta, statusChip, type RosterShow } from "@/lib/my-students-view";
import { getToggle } from "@/lib/settings";

import { FilterForm } from "./filter-form";
import { RosterPdfButton } from "./roster-pdf-button";

export const metadata = { title: "My Students" };

const SELECT = "border-[#d8c7f9] h-[54px] w-full rounded-[14px] border bg-white px-3 text-[15px] font-semibold";

function toStr(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw.trim() !== "" ? raw.trim() : undefined;
}
function toId(value: string | string[] | undefined): number | undefined {
  const n = Number(toStr(value));
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

export default async function MyStudentsPage({ searchParams }: PageProps<"/my-students">) {
  // All three roles; what each one SEES is decided in the loader, from the database rather than from the session.
  const user = await requireNavAccess("/my-students");
  const params = await searchParams;
  const isTeacher = user.role === "TEACHER";
  const show = parseShow(toStr(params.show));
  const q = toStr(params.q);
  const teacherId = isTeacher ? undefined : toId(params.teacherId);

  const view = await loadMyStudents(user, { teacherId, courseId: toId(params.courseId), q, show });
  const showPhone = await getToggle("roster_show_phone"); // contact numbers are a Settings decision
  const teachers = isTeacher ? [] : await db.teacher.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });

  const mon = monthShort(view.month.month);
  const href = (over: Partial<{ show: RosterShow }>) => {
    const sp = new URLSearchParams();
    if (view.selected) sp.set("courseId", String(view.selected.id));
    if (teacherId) sp.set("teacherId", String(teacherId));
    if (q) sp.set("q", q);
    const s = over.show ?? show;
    if (s !== "all") sp.set("show", s);
    const qs = sp.toString();
    return qs ? `/my-students?${qs}` : "/my-students";
  };

  const chips: { key: RosterShow; label: string }[] = [
    { key: "all", label: "All" },
    ...(view.showPaid ? [{ key: "notpaid" as const, label: `Not paid ${mon}` }] : []),
    { key: "dropped", label: "Dropped" },
  ];

  const pdf = view.selected && {
    filename: `xenon-my-students-${colomboNow().date}.pdf`,
    title: `${view.selected.label} — ${view.rows.length} ${view.rows.length === 1 ? "student" : "students"}`,
    subtitle: [isTeacher ? "Your own class" : "One class", q && `matching "${q}"`, show === "dropped" ? "dropped enrolments" : "active enrolments"].filter(Boolean).join(" · "),
    head: ["Name", "Card number", "Grade", "School", "Fee tier", ...(showPhone ? ["Phone"] : [])],
    body: view.rows.map((s) => [
      s.dropped ? `${s.name} (dropped)` : s.name, s.cardNumber ?? "—", s.grade, s.school ?? "—", s.feeTier, ...(showPhone ? [s.phone ?? "—"] : []),
    ]),
  };

  return (
    <div className="mx-auto max-w-xl space-y-3">
      <div className="flex items-end justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">My students</h1>
        {pdf && <RosterPdfButton {...pdf} />}
      </div>

      {view.blocked && (
        <p className="border-destructive bg-destructive-soft text-destructive rounded-lg border px-4 py-3 text-sm">
          This login is not linked to a teacher record, so it has no classes. An administrator can link it under Setup → Teachers.
        </p>
      )}

      <FilterForm>
        {show !== "all" && <input type="hidden" name="show" value={show} />}
        {!isTeacher && (
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-[#6d637f]">
            Teacher
            <select name="teacherId" key={`t-${teacherId ?? ""}`} defaultValue={teacherId ?? ""} className={SELECT}>
              <option value="">All teachers</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-[#6d637f]">
          Class
          <select name="courseId" key={`c-${view.selected?.id ?? ""}`} defaultValue={view.selected?.id ?? ""} className={SELECT}>
            {view.options.length === 0 && <option value="">No classes</option>}
            {view.options.map((o) => <option key={o.id} value={o.id}>{o.label} · {o.students}</option>)}
          </select>
        </label>
        <div className="relative">
          <Search className="absolute top-3.5 left-3.5 size-5 text-[#6d637f]" aria-hidden />
          <input
            type="search" name="q" key={`q-${q ?? ""}`} defaultValue={q ?? ""} aria-label="Find in this class" placeholder="Find in this class"
            autoComplete="off" className="h-12 w-full rounded-[14px] border border-[#d8c7f9] bg-white pr-3 pl-11 text-[15px]"
          />
        </div>
        <noscript><button type="submit" className="min-h-11 rounded-lg border px-4 text-sm font-semibold">Show</button></noscript>
      </FilterForm>

      {view.counts && (
        <div className="flex gap-2">
          <div className="min-w-0 flex-1 rounded-xl border bg-white p-2.5"><div className="text-xs text-[#6d637f]">Students</div><div className="text-lg font-bold">{view.counts.students}</div></div>
          {view.showPaid && (
            <>
              <div className="min-w-0 flex-1 rounded-xl border bg-white p-2.5"><div className="text-xs text-[#6d637f]">Paid {mon}</div><div className="text-lg font-bold text-[#0B4A24]">{view.counts.paid}</div></div>
              <div className="min-w-0 flex-1 rounded-xl border bg-white p-2.5"><div className="text-xs text-[#6d637f]">Not yet</div><div className="text-lg font-bold text-[#6B3200]">{view.counts.notYet}</div></div>
              {view.counts.free > 0 && (
                <div className="min-w-0 flex-1 rounded-xl border bg-white p-2.5"><div className="text-xs text-[#6d637f]">Free</div><div className="text-lg font-bold text-[#1E4E9A]">{view.counts.free}</div></div>
              )}
            </>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <Link
            key={c.key} href={href({ show: c.key })} aria-current={show === c.key ? "true" : undefined}
            className={`inline-flex h-11 items-center rounded-full border px-4 text-[13px] ${
              show === c.key ? "border-[#8133d6] bg-[#8133d6] font-semibold text-white" : "border-[#d8c7f9] bg-white font-medium text-[#16111f]"
            }`}
          >
            {c.label}{c.key === "dropped" && view.droppedCount > 0 ? ` · ${view.droppedCount}` : ""}
          </Link>
        ))}
      </div>

      {view.selected && view.rows.length === 0 ? (
        <p className="rounded-xl border bg-white px-4 py-6 text-sm text-[#6d637f]">
          {show === "dropped" ? "Nobody has dropped this class." : q ? "Nobody matches that." : show === "notpaid" ? `Everyone has paid for ${mon}.` : "Nobody is enrolled in this class."}
        </p>
      ) : (
        <ul className="overflow-hidden rounded-2xl border bg-white">
          {view.rows.map((s) => {
            const chipState = s.dropped ? "dropped" : s.state;
            const chip = chipState ? statusChip(chipState) : null;
            return (
              <li key={s.id} className="flex min-h-[68px] items-center gap-2.5 border-b py-2.5 pr-1.5 pl-3 last:border-b-0">
                <span className="flex h-[54px] w-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#f1eaff]">
                  {s.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- stored, already-compressed photo; same pattern as the student profile
                    <img src={s.photoUrl} alt="" width={44} height={54} loading="lazy" decoding="async" className="size-full object-cover" />
                  ) : (
                    <User className="size-6 text-[#8133d6]" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-snug font-semibold break-words">{s.name}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="shrink-0 rounded-full border border-[#d8c7f9] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#3B2A6B]">{s.feeTier}</span>
                    {chip && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${chip.className}`}>{chip.text}</span>}
                  </span>
                  <span className="mt-0.5 block text-[12.5px] break-words text-[#6d637f]">{rosterMeta(s)}</span>
                </span>
                {showPhone && s.phone && (
                  <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${s.name}`} className="flex size-11 shrink-0 items-center justify-center text-[#4a237a]">
                    <Phone className="size-5" aria-hidden />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
