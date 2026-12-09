# Pain Journal — Claude guide

Expo app for tracking pain recovery: quick daily check-ins, then learning what makes pain better or worse.
This file holds only rules that apply everywhere. **Before working on a feature, read its file in `docs/`** (index at the bottom).

## Tech stack
- Expo (React Native 0.86, New Architecture) + Expo Router (file-based), TypeScript strict
- NativeWind v4 (Tailwind), Zustand (local/persisted state), TanStack Query (server state, incl. the session)
- Supabase (`@supabase/supabase-js`) for auth, DB, Storage and Deno edge functions (AI via Claude, server-side only)
- React Hook Form + Zod; Reanimated + gesture-handler; react-native-svg; victory-native + Skia for charts
- RevenueCat (Premium), Sentry (errors), HealthKit (read-only), expo-notifications (local reminders only)
- React Compiler is ON (`app.json` `experiments.reactCompiler`)

## Commands
- Tests: `npm test` · Lint: `npm run lint` · Types: `npx tsc --noEmit` (CI runs lint, typecheck and tests)
- Installing packages needs `--legacy-peer-deps` (jest-expo / eslint peer version lag)
- Seed a test user: `npm run seed:user -- [--days N] [--free]` (needs `.env.seed`)
- Native module or `app.json` plugin change → needs a rebuild (`npx expo run:ios` / EAS), not just reload

## Project structure
```
src/
  app/          Expo Router routes only, no business logic. (auth)/, (tabs)/, settings/, checkin/, training/, insights/ ...
                Root _layout.tsx owns the auth/onboarding redirect guard and mounts the global hosts.
  components/   ui/ (shared primitives), plus folders per feature (checkin/, settings/, training/, oak/, premium/ ...)
  hooks/        TanStack Query hooks (useCheckins, useProfile, useSession ...) and other hooks
  lib/          Pure logic (tested), supabase.ts, validations/<domain>.ts, i18n/, theme.ts
  store/        Zustand stores, one per domain: use<Domain>Store.ts
  utils/        toast.ts, haptics.ts, sounds.ts, image.ts, notifications.ts
supabase/functions/   Edge functions (separate Deno TS project, excluded from app tsconfig)
supabase_*.sql        Migrations at repo root, run manually in the SQL editor (no supabase CLI folder)
```

## Code rules
1. TypeScript strict, no `any`. Named exports everywhere except route screens (`export default function`, required by Expo Router).
2. Pure logic goes in `src/lib/` with a colocated `*.test.ts`. Screens stay thin.
3. Use `@expo/vector-icons`. No deprecated React Navigation imports.
4. Library wrappers are the only importers of their library: `utils/haptics.ts` (expo-haptics), `utils/sounds.ts` (expo-audio), `lib/health/healthkit.ts`, `lib/purchases.ts`, `lib/sentry.ts`, `lib/appleAuth.ts` (expo-apple-authentication, expo-crypto). Optional native modules are loaded with a guarded dynamic `import()` so old builds and Expo Go don't crash.
5. Don't refactor the flare-up form's files onto shared components without asking (the user tuned them by hand).

## React Compiler gotchas
- Render code that reads the clock or locale non-reactively gets cached. In components use `useToday()` (never `todayLocalDate()`) and the reactive `locale` from `useTranslation()` (never `currentDateFnsLocale()`).
- Reanimated shared values: write with `.set()` / read with `.get()` in callbacks, not `.value =`.

## Dates
- All local-date math goes through `src/lib/dates.ts`. Never `toISOString()` for a local date, and never `ts.slice(0, 10)` on a `timestamptz`: use `toLocalDate(ts)`. Lithuania is UTC+2/+3.

## Styling (NativeWind)
- Always `className`, never `StyleSheet.create`. `style` only for values Tailwind can't express, and for state (see next point).
- **Remount gotcha:** don't swap classNames when state changes (selected chip, active segment). Keep classes stable and drive visual state through `style` or an always-rendered layer shown via opacity.
- Every colour class needs a `dark:` pair. Pages use `bg-background dark:bg-backgroundDark`, primary actions use `bg-primary dark:bg-primaryDark`.
- `gray-50…950` classes **don't exist** (`gray` is a single token). Use `gray`, `strongGray`, `borderLight`/`borderDark`.
- Text sizes come from the named scale: `text-hero/display/title/nav/section/heading/value/body/label/caption`. `text-md` is not a class.
- Colours live in both `tailwind.config.js` and `src/lib/theme.ts`: change both (and the splash colour in `app.json` for `background`).
- Small secondary text on light surfaces: `text-strongGray dark:text-gray` (bare `gray` fails contrast).

## UI rules
- **No `Alert.alert` anywhere.** Async results → `toast.success/error/info` from `@/utils/toast`. Confirmations → `ConfirmModal`; menus → `ActionSheet` (both built on `OptionSheet`).
- Never show a real RN `<Modal>` at the moment a screen is pushed or dismissed (it freezes touch). Global overlays (`ToastModalHost`, celebration hosts) are plain in-tree views. Call `toast.*` **before** `router.back()`.
- Use the shared pieces, don't hand-roll: `Input`, `Button`, `SectionTitle`, `ScaleSliderCard` (the one rating slider), `AppDatePicker`, `YesNoField`, `SettingsSection`/`SettingsRow`, `SelectPill`/`SelectPillGroup` (chips) and `OptionCard`/`OptionCardGroup` (single-choice cards), all in `components/selection/`.
- `YesNoField` must stay two buttons with an unanswered state. Never a `Switch`.
- Never pre-fill a value from a previous check-in, and never default a slider to a number: untouched must save as `null`.
- Header buttons: use `headerRightWithoutGlass()` / `headerLeftWithoutGlass()`, never plain `headerRight`.
- Forms with text fields: ScrollView with `keyboardShouldPersistTaps="handled"`, `keyboardDismissMode="interactive"`, `automaticallyAdjustKeyboardInsets`, and spread `useKeepFocusedInputVisible()`.
- Haptics only through the semantic helpers in `utils/haptics.ts`. No sounds on taps or navigation.
- New wizards call `useStepHaptic(step)` once.
- Never leave a built screen unreachable: every new screen needs an entry point.

## Data and Supabase
- Screens and components never import `supabase` directly; go through hooks or `useAuthStore` actions.
- Hooks and store actions never throw: they return `{ error: string | null }`; callers `toast.error(error)`.
- Session state lives in the TanStack Query `['session']` cache via `useSession()`, not in Zustand.
- DB types are hand-written in `src/types/database.types.ts`: update them with every schema change.
- New per-user table → add it to `delete-account`'s `USER_TABLES` **and** `scripts/seed-test-user.ts`'s `USER_TABLES`, enable RLS scoped to `auth.uid()`.
- New field in `CheckinSymptoms` → also add it to `symptomsSchema` (Zod strips unknown keys silently).
- `src/lib/supabase.ts` must never throw when `.env` is missing (placeholder fallback is intentional).

## Edge functions
- The user id always comes from the session (`supabase.auth.getUser()`), never from the request body.
- Every billed / AI function calls `requirePremium()` right after `getUser()`.
- AI functions take `{ locale }` in the body and answer in that language (`LANGUAGE_NAMES` pattern).
- The Anthropic key is only a Supabase secret, never in `.env`.
- After changing a function, remind the user to redeploy it (`supabase functions deploy <name>`) and to run any new `supabase_*.sql` migration first.

## Product rules (explicit decisions, don't change without asking)
- **The app never suggests a diagnosis.** Point to a professional instead. Urgent symptoms always show the red-flag / call 112 path, before any Premium check.
- **Never paywall the daily habit** (check-ins, flare-ups, reminders, training logging). Charge for insight. Data is never deleted when Premium lapses.
- The oak never regresses or wilts. Celebrate showing up; no guilt, no streak-breaking, no "worst day".
- Findings only describe ("came before"), never claim a cause.

## Privacy
- Health data is GDPR special-category data. It reaches Anthropic only when AI insights are on.
- Nothing the user typed may reach Sentry: keep `sendDefaultPii: false` and the stripped breadcrumbs; only the Supabase user id is sent.
- Physio photos are never stored.

## i18n
- Every user-facing string goes through `t()` (or `useTranslation()` in components). Add each key to **both** `en.ts` and `lt.ts` (TypeScript enforces it).
- Lithuanian counts: `formatDayCount()` / `formatCount()`, never a hard-coded plural form.

## Testing
- Colocated `<name>.test.ts(x)`. Cover pure logic in `src/lib/`, Zod schemas, stores (mock `@/lib/supabase`), and UI primitives. Screens aren't tested yet.
- Haptics, sounds and HealthKit need a real device to verify.

## Docs index (read the matching file before you start)
| Working on | Read |
|---|---|
| Session, Supabase client, tables, query hooks, dates | `docs/data.md` |
| Routes, headers, screen registration, transitions | `docs/navigation.md` |
| App resume, day change, privacy cover, splash | `docs/app-lifecycle.md` |
| Components, NativeWind, theming, colours, type scale | `docs/ui.md` |
| Toasts, ConfirmModal/OptionSheet, AnimatedCheckmark | `docs/dialogs-toasts.md` |
| Forms, validation, Input, keyboard, date pickers | `docs/forms.md` |
| Settings tab and sub-pages, reminders, avatars, delete account | `docs/settings.md` |
| Haptics and sounds | `docs/haptics-sounds.md` |
| Home screen, unlocks, welcome guide, care step | `docs/home-journey.md` |
| History, calendar, late logging, pain chart | `docs/history.md` |
| Check-in wizard and fields | `docs/checkin.md` |
| Flare-up form and follow-up | `docs/flare-ups.md` |
| Exercises, presets, weekly goal, routine import | `docs/training.md` |
| Monthly Wrap | `docs/wrap.md` |
| Insights, findings, experiments, visit PDF, AI chat, AI functions | `docs/insights-ai.md` |
| Physio visits, physio-focus | `docs/physio.md` |
| Oak mascot, celebrations | `docs/oak-celebrations.md` |
| Onboarding, profile answers | `docs/onboarding.md` |
| Tests, seed script, ESLint | `docs/testing.md` |
| Apple Health | `docs/apple-health.md` |
| Sentry | `docs/error-tracking.md` |
| Premium, paywall, RevenueCat | `docs/premium.md` |
| Translations, locale | `docs/i18n.md` |

## Maintaining these files
- New facts about a feature go into its `docs/` file, not here. Only add to CLAUDE.md for a rule that applies across the whole app, and keep this file under ~200 lines.
- Write conclusions (what, why, workaround), not the debugging story. Correct or delete stale facts instead of adding a second version.
