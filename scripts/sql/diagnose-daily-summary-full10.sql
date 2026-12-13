-- Why does the Daily Summary say "Full 10" next to 13,200?   READ-ONLY.
--
-- Paste this whole file into the Neon SQL editor. It only reads (the transaction is READ ONLY and is rolled back).
-- Change the two values in the first block: part of the teacher's name, and the Colombo day you looked at.
--
-- What it shows, one row per payment that the Daily Summary added into that course's amount:
--   * tier       the fee tier frozen on the payment ("Full" counts as Full whatever the month was)
--   * month_mode NULL = the full fee, HALF = a half month, NO_CHARGE = nothing charged
--   * for_month  the month the money was paid FOR (a catch-up month is a second row for the SAME student)
--   * amount     what was charged; combo = the payment was charged at a combo price
-- The Daily Summary's "Full N" counts DISTINCT STUDENTS whose payment was on the Full tier; the amount adds EVERY row. So
-- N students can sit next to more (or fewer) than N x the fee: one student paying two months, a Half month, or a combo price.

BEGIN READ ONLY;

-- 1. every payment of that course on that Colombo day
WITH params AS (
  SELECT 'Bhadraji'::text AS teacher_like,        -- <-- part of the teacher's name
         DATE '2026-12-11'  AS day                  -- <-- the Colombo day on the Daily Summary
)
SELECT
  p."id"                                   AS payment_id,
  p."studentId"                            AS student_id,
  c."id"                                   AS course_id,
  t."name"                                 AS teacher,
  g."label" || ' ' || s."label"            AS grade_subject,
  ft."label"                               AS tier,
  p."chargeMode"                           AS month_mode,
  p."billingYear" || '-' || lpad(p."billingMonth"::text, 2, '0') AS for_month,
  p."amount"                               AS amount,
  (p."comboApplied")                       AS combo,
  to_char(p."paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Colombo', 'HH24:MI') AS paid_at_colombo
FROM "Payment" p
JOIN "Course"  c  ON c."id" = p."courseId"
JOIN "Teacher" t  ON t."id" = c."teacherId"
JOIN "Grade"   g  ON g."id" = c."gradeId"
JOIN "Subject" s  ON s."id" = c."subjectId"
LEFT JOIN "FeeTier" ft ON ft."id" = p."feeTierId"
CROSS JOIN params
WHERE p."kind" = 'CLASS'
  AND p."cancelled" = false
  AND t."name" ILIKE '%' || params.teacher_like || '%'
  AND (p."paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Colombo')::date = params.day
ORDER BY c."id", p."studentId", p."billingYear", p."billingMonth";

-- 2. the same rows added up the way the screen does it: students per tier, payments, and the money
WITH params AS (
  SELECT 'Bhadraji'::text AS teacher_like, DATE '2026-12-11' AS day
)
SELECT
  c."id"                                   AS course_id,
  ft."label"                               AS tier,
  COALESCE(p."chargeMode"::text, 'full fee') AS month_mode,
  p."amount"                               AS unit_amount,
  count(DISTINCT p."studentId")            AS students,
  count(*)                                 AS payments,
  sum(p."amount")                          AS money
FROM "Payment" p
JOIN "Course"  c  ON c."id" = p."courseId"
JOIN "Teacher" t  ON t."id" = c."teacherId"
LEFT JOIN "FeeTier" ft ON ft."id" = p."feeTierId"
CROSS JOIN params
WHERE p."kind" = 'CLASS'
  AND p."cancelled" = false
  AND t."name" ILIKE '%' || params.teacher_like || '%'
  AND (p."paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Colombo')::date = params.day
GROUP BY c."id", ft."label", p."chargeMode", p."amount"
ORDER BY c."id", ft."label", p."amount" DESC;

-- 3. students who paid MORE THAN ONE row that day (a catch-up month): they are one student in "Full N" but two rows in the money
WITH params AS (
  SELECT 'Bhadraji'::text AS teacher_like, DATE '2026-12-11' AS day
)
SELECT p."courseId" AS course_id, p."studentId" AS student_id, count(*) AS payments, sum(p."amount") AS money
FROM "Payment" p
JOIN "Course"  c ON c."id" = p."courseId"
JOIN "Teacher" t ON t."id" = c."teacherId"
CROSS JOIN params
WHERE p."kind" = 'CLASS' AND p."cancelled" = false
  AND t."name" ILIKE '%' || params.teacher_like || '%'
  AND (p."paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Colombo')::date = params.day
GROUP BY p."courseId", p."studentId"
HAVING count(*) > 1
ORDER BY p."courseId", p."studentId";

ROLLBACK;
