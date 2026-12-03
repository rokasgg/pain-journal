-- Body-area icon for each exercise in the library ("My exercises").
-- Run once in the Supabase SQL editor, like the other supabase_*_migration.sql
-- files. Idempotent: safe to re-run.
--
-- A short id of the body part the exercise works (neck, trapezius, shoulders,
-- chest, shoulder_blades, lower_back, hip, glutes, quads, knee, shin, foot).
-- No check constraint on purpose: the app treats any unknown value as "no
-- area", so adding a new icon later needs no migration. Rows left null fall
-- back to a keyword guess from muscle_group / name in the app.

alter table public.exercises
  add column if not exists body_area text;
