import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { shiftDay } from "@/lib/daily-summary-dates";
import { shapePaymentDetails, type PaymentDetails, type RawPaymentRow } from "@/lib/payment-details";

/**
 * The ONE database read behind Reports › Payment details. Read-only (a single SELECT) and it never touches
 * `takePayment`, receipts or any write path. The Colombo day is computed in SQL exactly as the one-off script did;
 * the extra `paidAt` bounds only let Postgres use the index instead of scanning every payment: Colombo is UTC+5:30,
 * so every payment of the Colombo days from..to lies inside (from - 1 day .. to + 2 days) in UTC. The exact Colombo
 * day test is still applied inside that window.
 *
 * The card UID is NOT selected, only whether the student has one (`has_uid`).
 *
 * `refs` finds the lowest payment id of each receipt that has a row in the window (XN-n is the LOWEST id of the
 * transaction, even when its other rows are outside the window). A legacy row with no `transactionRef` stands alone.
 */
export async function loadPaymentDetails(from: string, to: string): Promise<PaymentDetails> {
  const lo = `${shiftDay(from, -1)} 00:00:00`;
  const hi = `${shiftDay(to, 2)} 00:00:00`;
  const rows = await db.$queryRaw<RawPaymentRow[]>(Prisma.sql`
    with win as (
      select p.* from "Payment" p
       where p."paidAt" >= ${lo}::timestamp and p."paidAt" < ${hi}::timestamp
    ),
    refs as (
      select "transactionRef" r, min(id) m from "Payment"
       where "transactionRef" in (select "transactionRef" from win where "transactionRef" is not null)
       group by 1
    )
    select p.id, p.kind::text kind, p.amount::text amount, p."billingYear" by, p."billingMonth" bm, p."chargeMode"::text cm,
           p.cancelled, p."cancelReason" cancel_reason, p."transactionRef" tref, refs.m ref_min,
           to_char(((p."paidAt" at time zone 'UTC') at time zone 'Asia/Colombo'), 'YYYY-MM-DD') d,
           to_char(((p."paidAt" at time zone 'UTC') at time zone 'Asia/Colombo'), 'HH24:MI') t,
           s.name student, s."cardNumber" card, (s."cardUid" is not null and s."cardUid" <> '') has_uid,
           c.name cname, g.label glabel, sb.label slabel, ct.label ctlabel, te.name tname,
           ft.label tier, ft.code tcode,
           coalesce(sf.name, u.username) taken_by
      from win p
      join "Student" s on s.id = p."studentId"
      left join "Course" c on c.id = p."courseId"
      left join "Grade" g on g.id = c."gradeId"
      left join "Subject" sb on sb.id = c."subjectId"
      left join "ClassType" ct on ct.id = c."classTypeId"
      left join "Teacher" te on te.id = c."teacherId"
      left join "FeeTier" ft on ft.id = p."feeTierId"
      left join "User" u on u.id = p."takenById"
      left join "Staff" sf on sf.id = u."staffId"
      left join refs on refs.r = p."transactionRef"
     where to_char(((p."paidAt" at time zone 'UTC') at time zone 'Asia/Colombo'), 'YYYY-MM-DD') between ${from} and ${to}
     order by ((p."paidAt" at time zone 'UTC') at time zone 'Asia/Colombo'), p.id`);
  return shapePaymentDetails(rows, from, to);
}
