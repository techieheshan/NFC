-- Subject icon: one optional text column holding an icon KEY (see src/lib/subject-icons.tsx). NULL means "no icon chosen".
-- Additive only: nullable, no default, no backfill, no index. Existing rows and old app versions are unaffected
-- (old code never selects it). Adding a nullable column without a default is a metadata-only change in Postgres 11+.
-- Wait at most 3 seconds for a lock; if it is not free the statement fails and nothing is applied.
SET lock_timeout = '3s';

-- AlterTable
ALTER TABLE "Subject" ADD COLUMN "icon" TEXT;
