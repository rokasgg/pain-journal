# Premium and purchases

Read this when working on Premium gates, the paywall, RevenueCat or subscriptions. The global rules are in CLAUDE.md.

## Premium (`src/lib/premium.ts`, `src/hooks/usePremium.ts`, `src/lib/purchases.ts`)
- **The rule: never paywall the daily habit, charge for the insight.**
  - **Free:** check-ins (incl. late logging), flare-ups and the morning follow-up, the History calendar and day details for the last `FREE_HISTORY_DAYS` (30), the Week/Month charts (all metrics) and stat tiles, the oak, journey, celebration, reminders, Apple Health and **Experiments**.
  - **Premium:** every AI feature (chat, pattern analysis, physio summary, routine generation, physio-focus), full history (older calendar days, the "All" range, older detail screens), the visit PDF, physio visits, **Findings + the flare-up detective** (incl. `FlareLeadUpCard`), the **AI exercise import** (`routine/new`, `routine/review`) and the **Monthly Wrap**. The exercise library, presets and logging workouts are free (see Training).
  - **Data is never deleted or hidden server-side when Premium lapses**; only the UI locks, and the copy says so.
- **Purchases are RevenueCat** (`react-native-purchases`, a native module, so it needs a rebuild). **`src/lib/purchases.ts` is the only importer**, through a guarded dynamic `import()` like `healthkit.ts`. Expo Go, Android (not set up yet) and a missing `EXPO_PUBLIC_REVENUECAT_IOS_KEY` all just report "unavailable"; every call returns `{ …, error }`.
  - **Keys:** local `.env` uses RevenueCat's **Test Store** key (`test_…`, simulated purchases, no App Store Connect needed). `loadPurchases()` refuses a `test_` key outside `__DEV__`, so TestFlight/App Store builds need the `appl_…` key (in `eas.json`'s env).
  - **Not used on purpose:** RevenueCat's SPM/Swift setup (the RN package already bundles the iOS SDK via CocoaPods), `react-native-purchases-ui` Paywalls (the custom `paywall.tsx` is translated and feature-specific) and Customer Center (a possible later addition to the Settings Premium row; it needs that same native package).
  - App user id = the Supabase user id. `usePremiumLifecycle()` (root layout) logs in and out and pushes CustomerInfo updates into the cache.
  - The entitlement id is `oakwise_premium` (`PREMIUM_ENTITLEMENT` in `premium.ts` and `ENTITLEMENT_ID` in `_shared/entitlement.ts` must match). The 7-day trial is an App Store intro offer, not app logic.
- **The source of truth is the `subscriptions` table** (`supabase_premium_migration.sql`, repo root, run once). It's select-only for the user, and only the service role writes it. **It's deliberately not a `profiles` column:** the client upserts profiles, so a user could grant themselves Premium.
  - **`revenuecat-webhook`** (deploy with `--no-verify-jwt`, secret `REVENUECAT_WEBHOOK_SECRET`, sent by RevenueCat as `Authorization: Bearer …`) upserts it from RevenueCat events.
  - Active means `expires_at > now()`, so a cancellation keeps access until the period ends.
  - It's in `delete-account`'s `USER_TABLES`. Deleting the account doesn't cancel the Apple subscription, and the confirm copy says so.
- **Server enforcement:** `_shared/entitlement.ts` `requirePremium()` runs right after `getUser()` in `chat-about-data`, `analyze-patterns`, `physio-summary`, `generate-routine` and `physio-focus`.
  - It returns 402 `error_code: 'premium_required'`.
  - A missing or expired row falls back to RevenueCat's REST API (`REVENUECAT_SECRET_KEY`) for webhook lag.
  - `extractFunctionErrorMessage` maps the 402 to `premium.requiredError` and invalidates `['premium']`.
  - **Add `requirePremium` to any new billed edge function.**
- **`usePremium()`** = RevenueCat CustomerInfo **or** the active `subscriptions` row. Like `useJourney`, it **reports unlocked while loading**. The root splash also waits for it (it's a prefetch, like profile). In `__DEV__`, the Settings "Dev override" row cycles `usePremiumDevStore` (off → free → premium) to test the gates without a sandbox purchase.
- **Gate patterns** (`src/components/premium/`):
  - **`PremiumScreen`** wraps a whole Premium route in its default export (`function XContent()` + `export default function X() { return <PremiumScreen feature="…"><XContent /></PremiumScreen>; }`), so the content's hooks never run for free users. `showClose` is for headerless routes (`physio-visit/new`, `wrap/[month]`).
  - **`PremiumGate`** is for a section inside a screen (`fallback={null}` hides it).
  - **`LockedCard`** is the locked state: what it is, "your entries are kept", and "Try free for 7 days" → `/paywall?feature=…`.
  - **`PremiumBadge`** is the lock on tiles and chips.
  - **`usePremiumAction(feature)`** gives `{ isPremium, run, openPaywall }`; `paywallHref(feature)` is for `Link`s.
  - **Entry points link straight to the paywall when free** (Insights tiles, Wrap card/chips, the "All" range, locked calendar days); the screen gate is the backstop.
  - **The check-in never shows a paywall.** The training step is free (`showTrainingStep` follows `trainingEnabled`).
  - The Findings teaser shows the real count ("3 findings are ready"), since findings are computed on the phone for free.
  - A free tap on the Wrap card marks the month seen, so the card doesn't nag all month.
  - Locked calendar days draw empty via `style` (`lockedBefore`), per the NativeWind gotcha.
- **`PaywallContent`** (`src/components/premium/`, design: `assets/possible-app-design/subscription`) is the whole full-screen paywall. It's shared by `/paywall` and onboarding's trial step. Props: `subtitle`, `onClose` + `closeLabel` (the ✕), `onActivated(via)`, `onUnavailable` and `disabled`. It has:
  - a mint hero band under the status bar, with a stage-5 oak in a halo and "Grow your **recovery**"
  - four benefit rows with tinted icon tiles, plus "Daily check-ins are always free"
  - a Today / Day 5 / Day 7 trial timeline, shown only when the selected package has a free intro offer
  - two side-by-side plan cards. The annual card has a "−N%" badge computed against 12× the monthly price.
  - the CTA, the terms, and Restore / Terms / Privacy
  - **The reminder is best-effort, not promised.** A trial purchase calls `scheduleTrialEndingReminder(expiresAt)` (`utils/notifications.ts`), a one-off local notification 2 days before the trial converts. It asks for notification permission and is silently skipped if permission is denied, so the timeline's middle step only says "Trial ends soon" (never "we'll remind you"). Keep the copy a fact, not a promise.
  - **Onboarding's "Not now"** is both the ✕ (darker for contrast) and a visible text link under the footer (`showCloseText`), so App Review can see how to skip the trial.
  - **The trial is only promised when it's real.** `PaywallContent` shows the free-trial CTA, timeline and terms only when the selected product has a free intro offer, `trialLengthDays()` (`premium.ts`, tested) can read its length, **and** `getTrialEligibility()` (`purchases.ts`, RevenueCat's `checkTrialOrIntroductoryPriceEligibility`) says this Apple ID can still use it (a trial is once per subscription group, so a returning or restored user gets the plain "Continue"). If RevenueCat can't tell, the trial isn't promised; in `__DEV__` an UNKNOWN status counts as eligible because the Test Store can't tell. The length (`{{days}}`) and the reminder day (length − 2) come from the product, not from copy. The trial terms say where to cancel (Apple ID settings, 24 h before it ends). **The Settings row ("Try 7 days free") and `LockedCard` (`tryFree`) have no product at hand and still say 7 days: the App Store Connect intro offer must stay exactly 7 days (1 week) on both products.**
- **`src/app/paywall.tsx`** is a **plain pushed page** (swipe back works) with **no native header** (`headerShown: false`): the design's ✕ calls `router.back()`. It's **never a modal sheet that can be dragged down** (explicit request). It leads with `?feature=`, lists the benefits and the current offering's packages (annual first, "Best value"), and shows "Start 7-day free trial" only when the package really has a free intro price. It has Restore and the Terms (Apple's standard EULA) + Privacy links (`TERMS_URL`/`PRIVACY_POLICY_URL` in `src/constants/app.ts`). `PRIVACY_POLICY_URL` is `https://oakwise.eu/privacy/` (a static page in the separate public repo `rokasgg/oakwise-site`, served by GitHub Pages; the source draft is `legal/privacy.html`). App Review 3.1.2 needs it on the paywall, and the same URL goes into App Store Connect → App Information.
- **Settings:** an "Oakwise Premium" row at the top (Free / trial until / renews / ends). Free → the paywall; Premium → `showManageSubscriptions()`, falling back to the App Store subscriptions URL.
- **Store setup (manual):**
  - App Store Connect: a subscription group, monthly + annual, each with a 7-day free intro offer.
  - RevenueCat: the products, the `oakwise_premium` entitlement, the current offering (packages `$rc_annual` → `yearly`, `$rc_monthly` → `monthly`; the paywall sorts and labels by package type and shows only these two. **There is no lifetime product**: the webhook and REST fallback treat a grant without an expiry as not Premium), and the webhook URL + secret.
  - `supabase secrets set REVENUECAT_WEBHOOK_SECRET=… REVENUECAT_SECRET_KEY=…`
  - Redeploy the five AI functions, plus `delete-account` and `revenuecat-webhook`.
- **Not built yet:** a "Try Premium" CTA on the journey's "✨ New" cards for features that are also Premium, and Android (Play Billing via RevenueCat).
- **Paywall layout:** the hero, benefits and trial timeline scroll; the **plan cards, the Continue button, terms and links are pinned at the bottom**, so the prices are always visible (the cards used to sit in the scroll area and got cut off by the footer on normal iPhones).


## Welcome screen and splash cap
- After a purchase/restore on `/paywall`, the route swaps to `PremiumWelcome` (oak, unlocked benefits, "Start exploring") instead of a toast; it is an in-tree view, not a `<Modal>`. Onboarding's paywall still goes straight to Home (Home opens its own welcome guide).
- Root layout: the secondary prefetches (today's check-ins, premium) hold the splash for at most 5 s, and the profile query retries once, so an offline cold start reaches `ProfileLoadError` within seconds.
