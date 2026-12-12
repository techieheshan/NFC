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

Run from the repository folder, on the branch `feat/legacy-admission-backfill`. The script connects with `DIRECT_URL`, else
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
