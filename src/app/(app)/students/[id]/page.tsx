import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BookOpen, CheckCircle2, ChevronLeft, CreditCard, Info, Pencil, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requireNavAccess } from "@/lib/authz";
import { formatCardUid } from "@/lib/card-uid";
import { to12Hour } from "@/lib/colombo-time";
import { friendlyDate } from "@/lib/friendly-date";
import type { ArrearsStatus } from "@/lib/student-arrears";
import { loadStudentProfile } from "@/lib/student-profile";
import { loadProfileExtras } from "@/lib/student-profile-extras";
import { firstAndRest, groupThousands, paymentMeta, paymentWhat, sinceText, TILE_CLASS, tileFor } from "@/lib/student-profile-view";

export const metadata = { title: "Student profile" };

/**
 * The one place the arrears verdict is turned into pixels. Same colour set as the counter: green paid, orange owes (an icon and a word as well,
 * never colour alone), blue for free. "Overdue" (a PAST month unpaid) is the same orange with its own word and icon.
 */
const VERDICT: Record<ArrearsStatus, { className: string; word: string; icon: typeof CheckCircle2 }> = {
  green: { className: "bg-emerald-100 text-emerald-900 border-emerald-600", word: "Paid up", icon: CheckCircle2 },
  red: { className: "bg-orange-100 text-orange-900 border-orange-500", word: "Owes", icon: CreditCard },
  darkred: { className: "bg-orange-100 text-orange-900 border-orange-500", word: "Overdue", icon: AlertTriangle },
  grey: { className: "bg-sky-100 text-sky-900 border-sky-500", word: "Free tier", icon: Info },
};

const CARD = "bg-card rounded-2xl border p-4";

export default async function StudentProfilePage({ params }: PageProps<"/students/[id]">) {
  // ADMIN + STAFF, from the nav config on the parent route. TEACHER is excluded
  // deliberately: this screen shows a student's whole payment history.
  const user = await requireNavAccess("/students");

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const profile = await loadStudentProfile(id);
  if (!profile) notFound();
  const extras = await loadProfileExtras(id);

  const { student, arrears } = profile;
  const verdict = VERDICT[arrears.status];
  const VerdictIcon = verdict.icon;
  const owes = arrears.status === "red" || arrears.status === "darkred";
  const half = new Set(extras.halfMonths);

  const details: [string, string | null][] = [
    ["Card number", student.cardNumber],
    ["Card UID", student.cardUid ? formatCardUid(student.cardUid) : null],
    ["Grade", student.grade],
    ["School", student.school],
    ["Phone", student.phone],
    ["NIC", student.nic],
    ["Address", student.address],
    ["Registered", extras.registered || null],
  ];

  const pays = profile.payments.map((p) => ({
    p,
    what: paymentWhat(p),
    meta: paymentMeta({
      date: friendlyDate(p.date),
      tier: extras.payments[p.id]?.tier ?? null,
      mode: p.mode,
      by: extras.payments[p.id]?.by ?? null,
      cancelled: p.cancelled,
      cancelReason: extras.payments[p.id]?.reason ?? null,
    }),
    ref: extras.payments[p.id]?.ref ?? null,
  }));
  const payParts = firstAndRest(pays, 5);
  const attParts = firstAndRest(profile.attendance, 3);

  const PayRow = ({ r }: { r: (typeof pays)[number] }) => (
    <li className="flex items-start justify-between gap-3 py-3">
      <span className="min-w-0">
        <span className={`block font-medium break-words ${r.p.cancelled ? "line-through opacity-60" : ""}`}>{r.what}</span>
        <span className="text-muted-foreground block text-xs break-words">{r.meta}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className={`block font-semibold tabular-nums ${r.p.cancelled ? "line-through opacity-60" : ""}`}>{groupThousands(r.p.amount)}</span>
        {r.ref && <span className="text-muted-foreground block text-xs">{r.ref}</span>}
      </span>
    </li>
  );

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-10">
      <div className="-mx-1 flex items-center gap-1">
        <Button asChild variant="ghost" size="icon" className="size-11">
          <Link href="/search?tab=students" aria-label="Back to search">
            <ChevronLeft className="size-6" aria-hidden />
          </Link>
        </Button>
        <h1 className="text-lg font-semibold">Student</h1>
      </div>

      {/* --- header --- */}
      <section className={`${CARD} flex flex-col items-center gap-3`}>
        <div className="bg-muted h-52 w-44 overflow-hidden rounded-2xl border">
          {student.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={student.photoUrl} alt={`Photo of ${student.name}`} className="size-full object-cover" />
          ) : (
            // Photos are optional, so every surface needs this fallback.
            <div className="text-muted-foreground grid size-full place-items-center text-center">
              <span>
                <UserRound className="mx-auto size-14" aria-hidden />
                <span className="mt-1 block px-1 text-xs">{student.cardNumber ?? "no card"}</span>
              </span>
            </div>
          )}
        </div>
        <h2 className="text-center text-[22px] leading-tight font-bold break-words">{student.name}</h2>
        <div className="flex flex-wrap justify-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${verdict.className}`}>
            <VerdictIcon className="size-3.5" aria-hidden />
            {verdict.word}
            {owes && ` ${arrears.label}`}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              student.admissionPaid ? "border-emerald-600 bg-emerald-100 text-emerald-900" : "border-orange-500 bg-orange-100 text-orange-900"
            }`}
          >
            {student.admissionPaid ? <CheckCircle2 className="size-3.5" aria-hidden /> : <AlertTriangle className="size-3.5" aria-hidden />}
            {student.admissionPaid ? "Admission paid" : "Admission owing"}
          </span>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 pt-1">
          <Button asChild className="h-12 rounded-xl text-[15px] font-semibold">
            <Link href={`/payment-new/${student.id}`}>Take payment</Link>
          </Button>
          <Button asChild variant="outline" className="h-12 gap-1.5 rounded-xl text-[15px] font-semibold">
            <Link href={`/registration?studentId=${student.id}`}>
              <Pencil className="size-4" aria-hidden />
              Edit
            </Link>
          </Button>
        </div>
      </section>

      {/* --- details --- */}
      <section className="bg-card rounded-2xl border px-4">
        <dl className="divide-y text-sm">
          {details.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-2.5">
              <dt className="text-muted-foreground shrink-0">{k}</dt>
              <dd className={`text-right font-medium break-words ${k === "Card number" || k === "Card UID" ? "font-mono" : ""}`}>{v ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* --- classes --- */}
      <h2 className="pt-1 text-base font-bold">Classes</h2>
      {profile.enrolments.length === 0 ? (
        <p className={`${CARD} text-muted-foreground text-sm`}>No enrolments.</p>
      ) : (
        profile.enrolments.map((e) => {
          const row = profile.history.find((h) => h.courseId === e.courseId);
          const x = extras.courses[e.courseId];
          const tiles = row?.cells.map((c, i) => {
            const m = profile.months[i];
            return { label: m.label, tile: tileFor(c, c === "paid" && half.has(`${e.courseId}:${m.year}:${m.month}`)) };
          });
          const Tiles = ({ list }: { list: NonNullable<typeof tiles> }) => (
            <ul className="grid grid-cols-3 gap-1.5">
              {list.map((t) => (
                <li key={t.label} className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-xs ${TILE_CLASS[t.tile.kind]}`}>
                  <span>{t.label.split(" ")[0]}</span>
                  <span className="font-bold">{t.tile.word}</span>
                </li>
              ))}
            </ul>
          );
          return (
            <section key={e.courseId} className={`${CARD} space-y-3`}>
              <div className="flex items-start gap-3">
                <span className="bg-secondary text-primary grid size-10 shrink-0 place-items-center rounded-xl">
                  <BookOpen className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">{e.course}</p>
                  <p className="text-muted-foreground text-sm">{e.teacher}</p>
                </div>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="bg-secondary text-secondary-foreground rounded-full px-2.5 py-0.5 text-xs font-semibold">{e.feeTier}</span>
                  {e.status === "DROPPED" && <span className="text-muted-foreground rounded-full border px-2 py-0.5 text-xs">Dropped</span>}
                </span>
              </div>
              {x?.when && <p className="text-muted-foreground text-sm">{x.when}</p>}
              {tiles && (
                <>
                  <Tiles list={tiles.slice(-6)} />
                  <details className="group">
                    <summary className="text-primary flex min-h-11 cursor-pointer items-center justify-between text-sm font-semibold">
                      <span className="text-muted-foreground text-xs font-normal">{sinceText(x?.since ?? null)}</span>
                      <span>Full year ›</span>
                    </summary>
                    <div className="pt-1">
                      <Tiles list={tiles} />
                    </div>
                  </details>
                </>
              )}
              {!tiles && x?.since && <p className="text-muted-foreground text-xs">{sinceText(x.since)}</p>}
            </section>
          );
        })
      )}
      {profile.enrolments.some((e) => e.status === "ACTIVE") && (
        // The tier is changed in Registration (its dialog warns that unpaid months are charged at the new tier). Only an ADMIN can:
        // the server refuses anyone else, so staff get the sentence instead of a control that cannot work.
        <div>
          {user.role === "ADMIN" ? (
            <Button asChild variant="outline" className="h-12 w-full gap-1.5 rounded-xl">
              <Link href={`/registration?studentId=${student.id}`}>Change fee tier</Link>
            </Button>
          ) : (
            <p className="text-muted-foreground text-sm">Only an admin can change the fee tier.</p>
          )}
        </div>
      )}

      {/* --- payments --- */}
      <h2 className="pt-1 text-base font-bold">Payments</h2>
      <section className="bg-card rounded-2xl border px-4">
        {pays.length === 0 ? (
          <p className="text-muted-foreground py-4 text-sm">Nothing paid yet.</p>
        ) : (
          <>
            <ul className="divide-y">{payParts.head.map((r) => <PayRow key={r.p.id} r={r} />)}</ul>
            {payParts.rest.length > 0 && (
              <details>
                <summary className="text-primary flex min-h-12 cursor-pointer items-center justify-center border-t text-sm font-semibold">
                  Show all payments ({pays.length})
                </summary>
                <ul className="divide-y">{payParts.rest.map((r) => <PayRow key={r.p.id} r={r} />)}</ul>
              </details>
            )}
          </>
        )}
      </section>

      {extras.extras.length > 0 && (
        <>
          <h2 className="pt-1 text-base font-bold">Extra payments</h2>
          <section className="bg-card rounded-2xl border px-4">
            <ul className="divide-y">
              {extras.extras.map((x) => (
                <li key={x.id} className="flex items-start justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className={`block font-medium break-words ${x.cancelled ? "line-through opacity-60" : ""}`}>{x.what}</span>
                    <span className="text-muted-foreground block text-xs break-words">{x.meta}</span>
                  </span>
                  <span className={`shrink-0 font-semibold tabular-nums ${x.cancelled ? "line-through opacity-60" : ""}`}>{groupThousands(x.total)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {/* --- attendance --- */}
      <h2 className="pt-1 text-base font-bold">Recent attendance</h2>
      <section className="bg-card rounded-2xl border px-4">
        {profile.attendance.length === 0 ? (
          <p className="text-muted-foreground py-4 text-sm">No attendance recorded.</p>
        ) : (
          <>
            <ul className="divide-y text-sm">
              {attParts.head.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="break-words">{a.course}</span>
                  <span className="text-muted-foreground shrink-0 text-right text-xs tabular-nums">{friendlyDate(a.date)}, {to12Hour(a.at)}</span>
                </li>
              ))}
            </ul>
            {attParts.rest.length > 0 && (
              <details>
                <summary className="text-primary flex min-h-12 cursor-pointer items-center justify-center border-t text-sm font-semibold">
                  Show all attendance ({profile.attendance.length})
                </summary>
                <ul className="divide-y text-sm">
                  {attParts.rest.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                      <span className="break-words">{a.course}</span>
                      <span className="text-muted-foreground shrink-0 text-right text-xs tabular-nums">{friendlyDate(a.date)}, {to12Hour(a.at)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </section>
    </div>
  );
}
