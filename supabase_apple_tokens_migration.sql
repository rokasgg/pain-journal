-- Sign in with Apple: the refresh token needed to revoke a user's Apple
-- authorization when they delete their account (App Store guideline 5.1.1(v)).
--   * apple_tokens: one row per user. Written by the apple-link edge function
--     right after an Apple sign-in, read and deleted ONLY by delete-account
--     (both use the service role).
--   * RLS is on with NO policies on purpose: unlike other per-user tables,
--     the user must never be able to read this (the app has no use for it),
--     so the anon and authenticated roles get no access at all.
--   * The token is useless without the Apple private key (.p8), which only
--     exists as a Supabase secret: Apple needs a client secret signed with it
--     for every request.
--
-- Run once in the Supabase SQL editor, BEFORE deploying apple-link and
-- delete-account. Idempotent. Also listed in delete-account's USER_TABLES and
-- scripts/seed-test-user.ts.

create table if not exists apple_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  updated_at timestamptz not null default now()
);

alter table apple_tokens enable row level security;

revoke all on apple_tokens from anon, authenticated;
