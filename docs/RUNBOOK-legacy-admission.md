# Runbook: mark legacy students "admission paid"

**What this fixes.** Students copied from the old system paid admission long ago, but Xenon never recorded it. Xenon therefore shows
"Admission owing" for them and the payment screen offers an admission fee, so one of them could be charged twice. This sets one
column, `Student.admissionPaid`, to true for those students. It creates **no payment, no receipt and no income**, so nothing appears
in today's Daily Summary, the income reports or any payslip.

**Who is touched.** A student qualifies only when all three hold:

1. `admissionPaid` is false;
2. the student has **no admission payment row at all**, not even a cancelled one (a cancelled admission means staff took it back on
   purpose: that student really is unpaid);
3. the student was created **before the cutoff**: the moment the last bulk import ended. Students registered at the counter after
   go-live are legitimately unpaid until they pay, and are never touched.

**The cutoff is yours to confirm.** The repository holds no import tool for students and nothing in the schema marks "imported", so the
script does not guess silently. It shows how many students were created per day and the minutes in which 10 or more students were
created at once (what a bulk import looks like), and suggests the end of the last such minute. Read that table. If it matches the day
the old data was loaded, the suggestion is right; otherwise pass your own `--cutoff=YYYY-MM-DD` (the start of that day in Colombo time).

## Steps (you run these yourself)

Run from the repository folder, on the commit that was released (the script ships in the release `release/2026-12-12`; the legacy-admission step is run AFTER that release is live and checked, never in the same sitting). The script connects with `DIRECT_URL`, else
`DATABASE_URL`, taken from your shell: it does **not** read `.env` by itself. Never paste the connection string into a file in the repo.

1. **Backup first.**
   - In the Neon console, create a **branch** of the production database named `backup-before-legacy-admission-<date>`. It costs nothing
     to keep and restores in a minute.
   - Also take a dump: `pg_dump --format=custom --no-owner "$DIRECT_URL" -f legacy-admission-before-<date>.dump`. Keep it outside the repo.
2. **Dry run (reads only).**
   ```
   export DIRECT_URL='<the production direct connection string>'   # this shell only
   npx tsx scripts/backfill-legacy-admission.ts
   ```
   It prints the database host, the counts, the creation-day table, the suggested cutoff, and writes the student ids (no names, no
   phone numbers) to `evidence/legacy-admission-ids-<date>.txt`. Check the host is the one you mean and the count is what you expect.
   To use your own cutoff: `... --cutoff=2026-09-01`. Run the dry run again until the table and the count look right.
3. **Apply (writes).**
   ```
   npx tsx scripts/backfill-legacy-admission.ts --apply \
     --ids-file=evidence/legacy-admission-ids-<date>.txt --expect-host=<the host the dry run printed>
   ```
   It refuses unless `--expect-host` equals the real host, it asks you to type the host again, and it refuses an edited or foreign id
   file. It re-checks every id inside one transaction and writes only if the number changed equals the number in the file; otherwise
   everything rolls back. It prints, and saves to `evidence/legacy-admission-rollback-<date>.sql`, the statement that undoes the run.
4. **Compare.**
   - Run the dry run again: it must say `0` students would be marked.
   - Open Daily Summary for today and for a day last week; open the monthly income report and a payslip: **every figure is the same as before.**
   - Open a legacy student in Search: "Admission paid". Open a student registered this week who has not paid: still "Admission owing".
   - Open the payment screen for a legacy student: no admission row.
5. **Roll back (only if something looks wrong).** Run the saved statement in the Neon SQL editor (it only sets the flag back to false
   for exactly the students of this run). Or restore the Neon branch. Keep the backup branch until you are sure.

## Why it is safe

- A second run finds nothing: marked students no longer qualify.
- Only the `admissionPaid` column changes (not even `updatedAt`). No `Payment` row is created, changed or removed.
- Registration still never charges anything; a student registered at the counter after go-live stays unpaid until they pay.
- A student can still be refused deletion-style protections: nothing in Xenon deletes a student, and an enrolment is protected by its
  payments and marks, not by this flag. Marking a student paid only makes the "already paid" guard in the payment screen stronger.
- Cancelling an admission receipt sets the flag back to false. Legacy students have no admission receipt, so nothing can flip them back.

## Rehearsal (12 Dec 2026, local throw-away database only)

Run on a local Postgres with 12 "legacy" students created in one minute long ago (an import burst), one student whose admission was
cancelled, one registered today and one already paid (all tagged "(rc-test)" and removed afterwards):

- Dry run: 12 would be marked; the creation-day table and the burst table printed; the cancelled-admission and the counter-today students were
  NOT in the list (a cancelled admission is a real unpaid case; a student created after the cutoff is a real new student).
- Apply (`--apply --ids-file=… --expect-host=127.0.0.1`, host typed again): 12 marked, expected 12; payments before and after: 174 and 174.
- The report-number fixture (Daily Summary today and yesterday, payslips per teacher, institute summary, month-end income, Not paid, Receipts,
  History) was identical before and after.
- A second dry run said 0 would be marked.
- The saved rollback statement put the 12 back to unpaid; the other three students were untouched throughout.

**What this rehearsal does NOT prove:** the real cutoff. On the real database the burst table shows when the old data was loaded; only
Kavin can confirm that date. Do not pass `--apply` until the dry-run count and the cutoff have been read and accepted.

## On the real database, in order (summary)

1. Neon: create the backup **branch** `backup-before-legacy-admission-<date>`; take the `pg_dump` (custom format) outside the repo.
2. Export `DIRECT_URL` in the shell only; run the dry run; check the printed **host** is the production host you mean.
3. Read the creation-day table and the burst table. **Kavin confirms the cutoff** (or passes `--cutoff=YYYY-MM-DD`). Re-run the dry run until it reads right.
4. `--apply` with the id file and `--expect-host`; type the host again.
5. Compare: second dry run = 0; Daily Summary (today and last week), month-end income and one payslip identical; a legacy student shows "Admission paid";
   a student registered this week still "Admission owing"; the payment screen offers no admission row for a legacy student.
6. Roll back only if something looks wrong: run the saved statement, or restore the Neon branch.
