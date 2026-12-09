# Oakwise: pre-submission checklist

Tick things off in order. Written 2026-12-09, after the App Store review, security and permissions audits.
Background on every service is in `oakwise-setup-handbook.md`. **Never touch real user accounts while testing: use throwaway accounts.**

## 1. Backend: run and deploy (nothing below works in production until done)

- [ ] Run `supabase_ai_consent_default_migration.sql` in the Supabase SQL editor (AI consent defaults to off; only resets profiles that never finished onboarding)
- [ ] Run `supabase_apple_tokens_migration.sql` if it was never run (the `apple_tokens` table)
- [ ] Deploy the changed functions:
  - `supabase functions deploy delete-account`
  - `supabase functions deploy apple-link`
  - `supabase functions deploy analyze-patterns`
  - `supabase functions deploy physio-summary`
  - `supabase functions deploy physio-focus`
  - `supabase functions deploy generate-routine`
- [ ] Check only `revenuecat-webhook` is deployed with `--no-verify-jwt`
- [ ] Secrets set (names only, `supabase secrets list`): `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_CLIENT_ID`, `APPLE_PRIVATE_KEY`, `REVENUECAT_SECRET_KEY`, `REVENUECAT_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`

## 2. Supabase dashboard checks

- [ ] **RLS is ON with `auth.uid()` policies** on the tables the repo has no SQL for: `checkins`, `flare_ups`, `reminder_settings`, `profiles`, `physio_assessments`, `muscle_findings`
- [ ] `muscle_findings` has no `user_id`: its insert/update/delete policies must check the parent `physio_assessments.user_id = auth.uid()`
- [ ] `avatars` bucket: unused now. Either delete it or restrict writes to the user's own folder
- [ ] Authentication: OTP rate limits on, leaked-password protection on, email OTP length 6, templates use `{{ .Token }}`
- [ ] Send yourself a real sign-up code from a fresh email address: it arrives, not in spam
- [ ] Seed script safety: `.env.seed` must point at a test project, or use only throwaway emails (it deletes the user with the exact email you pass)

## 3. HealthKit and iOS capabilities (check this on the Apple side AND on a real phone)

- [ ] developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → `com.rokas.oakwise` → **HealthKit** is ticked
- [ ] Same App ID: **Sign in with Apple** ticked, **Push Notifications** ticked (the app has the `aps-environment` entitlement)
- [ ] `eas build` output / credentials: the provisioning profile was regenerated after the capabilities changed (EAS normally does this itself; if the build complains about entitlements, run `eas credentials` and refresh)
- [ ] On a **real iPhone** (HealthKit does not work in the simulator): Settings → Apple Health row → the permission sheet appears with sleep, steps and workouts → allow → a check-in fills in sleep/steps
- [ ] Deny the permission once: the app still works, the switch stays off, a toast explains
- [ ] iPhone Settings → Health → Data Access & Devices → Oakwise shows read-only access
- [ ] The Apple Health row text says what is read and that it is read-only (it does: "Fills in sleep, steps and workouts… Read only")
- [ ] App Store Connect → App Privacy lists Health & Fitness (see section 6)

## 4. Test on a new TestFlight build (a full EAS build: `app.json` changed)

Use `eas build --profile production --platform ios`, then submit. Throwaway accounts only.

- [ ] Email sign-up with a 6-digit code, then onboarding, then Home (no flash of Home)
- [ ] Password reset by code
- [ ] **Sign in with Apple on a fresh install, then Settings → Delete account** (type DELETE). Must succeed without "sign in again". Then sign in with Apple again: it creates a new account
- [ ] Delete an email account: it logs out and returns to login, and signing in again fails
- [ ] Sign out, then sign in as someone else: none of the previous user's data (history, physio notes, wrap) shows
- [ ] Premium: paywall shows both packages, the sandbox purchase works, "Restore" works, trial text says 7 days and only shows when eligible
- [ ] No notification permission prompt appears at purchase
- [ ] Settings → Premium row → Manage subscription opens Apple's screen. The delete dialog shows Manage subscription for Premium users
- [ ] Privacy Policy row in Settings, and the links on login/register/paywall, open https://oakwise.eu/privacy/
- [ ] AI features: turning AI off in Settings blocks patterns, summary, chat and routine import. The consent text mentions Anthropic and Apple Health
- [ ] Physio photo import works and gives a routine
- [ ] Offline: turn on airplane mode, cold start: a retry screen, not onboarding
- [ ] Dark mode and Lithuanian on the main screens
- [ ] A native test crash shows up in Sentry without any typed text in it

## 5. App Store Connect: app record

- [ ] **Business → Paid Apps Agreement is Active** (legal entity checked, bank account added, US tax form submitted). Nothing about purchases works before this
- [ ] **EU trader declaration** completed (Business → Complete Compliance Requirements)

- [ ] Privacy Policy URL (App Information): https://oakwise.eu/privacy/
- [ ] Subscriptions: both products have localizations, prices, the 1-week intro offer, a review screenshot of the paywall, and are attached to the app version
- [ ] Subscription group localization filled in
- [ ] Age rating questionnaire (health-related content, no medical-advice claims)
- [ ] Category, description, keywords, support URL, screenshots (6.9" and 6.5" iPhone)
- [ ] Description and name make no medical claims ("diagnose", "treat", "cure")
- [ ] Trademark check for "Oakwise" (TMview / EUIPO) before the name is public
- [ ] Apple developer account type decided (individual vs organization) before the first review, because the seller name is shown publicly

## 6. App Privacy questionnaire (answer from this table)

| Data | Collected | Linked to user | Purpose | Shared with |
|---|---|---|---|---|
| Email, name | Yes | Yes | App functionality, account | Supabase (processor) |
| User ID | Yes | Yes | App functionality, analytics of errors | Supabase, Sentry |
| Health & Fitness (check-ins, pain, sleep, activity) | Yes | Yes | App functionality | Supabase; Anthropic only if AI is on |
| Other user content (notes, diagnosis, photos of exercise sheets) | Yes | Yes | App functionality | Anthropic only if AI is on (photos are not stored) |
| Purchases | Yes | Yes | App functionality | RevenueCat, Apple |
| Crash data | Yes | Yes (user id only) | App functionality | Sentry |
| Tracking | No | | | |

- [ ] The privacy policy says the same: names Anthropic, RevenueCat, Sentry, HealthKit not used for advertising, deletion removes all data but not Apple/RevenueCat billing records

## 7. App Review notes (the most useful 10 minutes)

- [ ] Create **two** demo accounts with the seed script, fresh emails only: `npm run seed:user -- --email demo1@example.com --password <strong> --days 14` and the same for demo2 (add `--free` on one so the paywall is visible)
- [ ] Demo accounts use email and password only (no Apple login)
- [ ] Notes include: demo email and password for both; "the first account may be deleted when testing deletion, use the second"; how to reach Premium (paywall → sandbox purchase, Settings → Premium); where deletion is (Settings → Account → Delete account, type DELETE); why an account is needed (private health data synced to your account); camera/photos are only for physio exercise sheets; Apple Health is optional and read-only; AI insights are optional, off until the user says yes, and send data to Anthropic; the app never diagnoses
- [ ] Contact details filled in

## 8. Final audits (run right before submitting)

- [ ] `app-store-review-auditor` on `config`
- [ ] `app-store-review-auditor` on `reviewer-access`
- [ ] `/code-review` on the final diff
- [ ] `npx tsc --noEmit`, `npm test`, `npm run lint` all clean (the `backfill.tsx` lint error is an old one: worth fixing first)

## 9. Release config

- [ ] `eas.json` production has the `appl_…` RevenueCat key (not the `test_` key: it is blocked in release builds)
- [ ] Version and build number bumped
- [ ] `EXPO_PUBLIC_SENTRY_DSN` set for the production build
- [ ] A production TestFlight build is installed and run once before pressing "Submit for Review"

## 10. After submitting

- [ ] Reply to App Review within a day if they ask something
- [ ] If rejected: read the exact guideline number, fix only that, resubmit, and add the fix to the handbook gotchas

## 11. Later

- [ ] ITMS-90725 warning: before April 2027, upgrade the Expo SDK to one built with the iOS 27 SDK (Xcode 27) and rebuild
