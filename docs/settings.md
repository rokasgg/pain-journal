# Settings, notifications and avatars

Read this when working on the Settings tab, its sub-pages, reminders, avatars or delete account. The global rules are in CLAUDE.md.

## Media / Avatars (`src/utils/image.ts`, `useAuthStore.uploadAvatar`)
- Picking a photo always goes through `pickAvatarImage()` from `@/utils/image` — it requests media-library permission (toasting an error and returning `null` if denied) and launches `expo-image-picker` with `mediaTypes: ['images']`, `allowsEditing: true`, `aspect: [1, 1]`. Don't call `expo-image-picker` directly from a screen.
- Uploading is a two-step flow, always in this order: `uploadAvatar(userId, localUri)` (uploads to the Supabase Storage `avatars` bucket at `${userId}/avatar.<ext>`, `upsert: true`, returns a cache-busted public URL) then `updateProfile({ avatarUrl })` to persist it on the user. Never skip the second call — the uploaded file isn't reflected in `user_metadata` until you do.
- Display avatars with `expo-image`'s `<Image source={{ uri }} contentFit="cover" className="rounded-full ..." />`, not `react-native`'s `Image` — falls back to a `Ionicons name="person"` placeholder circle when there's no `avatar_url`.
- Requires a public Supabase Storage bucket named `avatars` to exist on the project (not created by app code) — check for it before assuming avatar upload works end-to-end on a fresh Supabase project.

## Settings screen (`src/app/(tabs)/settings.tsx`)
- **Layout follows `assets/possible-app-design/settings`:**
  - a big "Settings" title
  - a profile card (avatar photo or initial, name, email, ›, opening `settings/edit-profile`)
  - grouped cards: **Recovery** (Injury info, About me, Training & physio), **Preferences** (Notifications, Language, Appearance with `ThemeSwitcher` inside the row, Vibration), **Privacy & data** (AI insights, Privacy policy), **Account** (Change password, Sign out, Delete account)
  - "Send feedback" and the app version at the bottom
- **Built from `src/components/settings/`:**
  - `SettingsSection`: an uppercase header plus one rounded card. It injects `isLast` into rows, so only dividers *between* rows draw.
  - `SettingsRow`: a tinted icon tile, title/subtitle, then a value, chevron or custom `accessory` (e.g. a `Switch`). There's a `below` slot for full-width content, and `tone="destructive"` for red rows. New settings should be rows, not hand-rolled `Pressable`s.
- **The AI insights subtitle discloses that entries are processed by Anthropic (Claude).** Keep that disclosure if the provider or wording changes.
- **"Change password"** opens the pushed page `settings/change-password`: an intro ("We'll email a code to …"), the shared `CodeEntryForm` (`purpose=recovery`, no "Change email"), then `NewPasswordForm`, which shows the success toast and then `router.back()`. The step is local state, not the global recovery flag, because that flag only affects screens inside `(auth)`. Registered in the root `_layout.tsx` with `headerBackTitle: t('tabs.settings')`.
- **"Send feedback"** only renders once `FEEDBACK_EMAIL` (`src/constants/app.ts`) is set.
- **The version** comes from `Constants.expoConfig.version`.
- **Delete account** (an App Store requirement, guideline 5.1.1(v)):
  - It goes through a destructive `ConfirmModal` with `confirmPhrase="DELETE"`: the "Delete forever" option stays disabled until the user types DELETE (case-insensitive, trimmed; the same word in both languages). For Premium users the dialog also shows a "Manage subscription" action (`ConfirmModal`'s `extraAction`, same handler as the Premium row), because deleting the account doesn't cancel the Apple subscription. Then `useAuthStore.deleteAccount()`, which invokes the **`delete-account` edge function** (`supabase/functions/delete-account/`).
  - The function identifies the user only from their session, never from the request body.
  - With the service-role key, it deletes every user table explicitly (not trusting FK cascades on the dashboard-created tables), then the profile, the avatar files, and finally the auth user (`auth.admin.deleteUser`).
  - **Accounts that use Sign in with Apple** (Apple requires revoking the user's Apple tokens on deletion). **The app never asks Apple a second time**: an earlier design opened Apple's sheet again at deletion, and iOS answered `ERR_REQUEST_CANCELED` even after the user tapped Continue (while sign-in from the login screen worked). Instead:
    - **At every Apple sign-in** the store sends Apple's one-time `authorizationCode` to the **`apple-link`** edge function (best effort; a failure doesn't fail the sign-in). It signs an ES256 client secret from the `.p8` key, trades the code at `appleid.apple.com/auth/token` for a refresh token, checks the token's `sub` matches the account's Apple identity, and stores the refresh token in **`apple_tokens`** (`supabase_apple_tokens_migration.sql`).
    - **`apple_tokens`** has RLS on and **no policies, on purpose**: the anon/authenticated roles have no access, so the app can never read a token. Only the service role (`apple-link`, `delete-account`) touches it. It isn't encrypted at the app level because it's useless without the `.p8` key (Apple needs a client secret signed with it for every request). It is in `USER_TABLES` of `delete-account` and the seed script.
    - **At deletion**, `delete-account` reads the stored token and revokes it at `/auth/revoke` **before deleting any data**, so a failure leaves the account intact and retryable.
    - It fails closed: missing token returns 409 `apple_token_missing` ("sign out, sign in with Apple once more, then try again", which stores one: it affects accounts that last signed in before this existed); an Apple failure or missing secrets return 500/502 `apple_revoke_failed` (logged, not skipped). `extractFunctionErrorMessage` maps these `error_code`s to `auth.errors.*`.
    - **Supabase secrets:** `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_CLIENT_ID` (= the bundle ID `com.rokas.oakwise`), `APPLE_PRIVATE_KEY` (the full `.p8` text). Never in the app or `.env`. `supabase secrets set APPLE_PRIVATE_KEY="$(cat AuthKey_XXXX.p8)"`.
    - **Deploy order:** run the migration, then `supabase functions deploy apple-link` and `delete-account`.
    - The Deno tests in `_shared/appleRevoke_test.ts` need `deno test`; the JWT signing was also checked once in Node.
  - Then the client signs out with `scope: 'local'`, because the user no longer exists server-side, and the root layout redirects to login.
  - **Deploy it with `supabase functions deploy delete-account`.** Add any new per-user table to its `USER_TABLES` list.
- **Launch blocker: health data under the GDPR.** Diagnosis text, MRI notes and stress levels are special-category health data. Before anyone but the owner uses the app, it needs:
  - an explicit consent step that names sending entries, the diagnosis and profile answers to Anthropic when AI is on (the onboarding AI question's `aiExplanation` already says so, but that isn't GDPR consent)
  - a real privacy policy (done: https://oakwise.eu/privacy/)
  - Export my data
- **Not built yet** (no placeholder rows): **Export my data**, which needs `expo-file-system` + `expo-sharing`. The **Privacy policy** row opens `PRIVACY_POLICY_URL` (`src/constants/app.ts`).

## Notifications (`src/utils/notifications.ts`, `src/hooks/useSyncReminderNotifications.ts`)
- Reminders are **local, on-device notifications** via `expo-notifications` — not remote push. No push tokens are stored; nothing server-side schedules anything. This requires a real dev/EAS build (`eas build --profile development` or `npx expo run:ios`/`run:android`) since native modules don't work in Expo Go.
- `syncReminderNotifications(settings)` in `src/utils/notifications.ts` is the single entry point: it always cancels the two fixed-identifier notifications (`'morning-reminder'`, `'evening-reminder'`) first, then — if `settings.push_enabled` — reschedules both from `morning_time`/`evening_time` (`"HH:mm"` strings) via `Notifications.scheduleNotificationAsync` with `repeats: true`. Using fixed identifiers means re-syncing always replaces rather than duplicates, so it's safe to call on every settings change or app launch.
- `useSyncReminderNotifications()` wraps this in a `useEffect` keyed on `useReminderSettings()` and is called once from the root `src/app/_layout.tsx`, so reminders stay in sync app-wide, not just while Settings is open.
- **The Notifications page is `src/app/settings/notifications.tsx`** (design: `assets/possible-app-design/notifications`). It's a **pushed page with a "‹ Settings" back button**, not a modal sheet. The old `modal/notifications.tsx` was deleted. The page has:
  - **A header-less card** with "Check-in reminders" and a switch. Turning it on calls `requestNotificationPermission()` first; if that's denied, it stays off and toasts `settings.notificationPermissionDenied`.
  - **"Remind me at"** with Morning and Evening `SettingsTimeRow`s (amber/indigo icon tiles, grey `HH:mm` chip). iOS shows an inline spinner with Cancel/Done under the row; Android uses the native dialog. **There's no free-text time entry** any more; the old free-text inputs accepted typos like "8.00".
    - The evening time is clamped to **≥ `EVENING_UNLOCK_HOUR`** (`src/lib/checkinTiming.ts`), and the footnote reads the same constant.
    - The morning time is clamped to before it.
    - The helpers are in `src/lib/time.ts` (tested).
  - **Auto-save, no Save button:** each change is an optimistic `useUpdateReminderSettings()` upsert, reverted with a toast on error. Root `useSyncReminderNotifications()` reschedules.
  - **A `NotificationPreview` card** showing the **real** `notifications.*` title and body for whichever reminder was last touched. If the notification copy changes, the preview changes with it. That copy now reads "Good morning 🌱 / Good evening 🌙 … takes under a minute". It's deliberately not neck-specific, since not every user's pain is in the neck.
- **Settings sub-pages are moving to this design under `src/app/settings/`.** Each one is pushed, registered in the root `_layout.tsx` with `headerBackTitle: t('tabs.settings')`, `headerTintColor: colors.primary`, a background-coloured header and no shadow, and built from `SettingsSection` (optional `title`, `footer`, `bare`) and `SettingsRow` (`iconTileClassName`/`iconColor`, `disabled`). Done so far:
  - **`settings/notifications.tsx`**
  - **`settings/language.tsx`:** a pushed page with one row per language (the native name in bold, the name in the current UI language underneath, and a ✓ on the selected one). Tapping applies it immediately, with no Save, and a footer says entries stay as written. It replaced the old two-option `ActionSheet` on the Settings row.
  - **`settings/edit-profile.tsx`:** a **pushed page like the other sub-pages**. It was briefly a modal sheet with Cancel/Save and was changed by explicit request. It has the native "‹ Settings" back button and **Save in its own `headerRight`** (set via `Stack.Screen` options).
    - **There's no Cancel button any more,** so leaving with unsaved edits (back button or swipe) is caught by a `beforeRemove` listener that shows a destructive "Discard changes?" `ConfirmModal`. This is the same pattern as `physio-visit/new.tsx`. A `skipGuardRef` lets the post-save `router.back()` through.
    - Save is greyed out until the form is dirty. The page has:
    - a big avatar (photo, or the initial on green) with a camera badge and a "Change photo" link
    - one card with an inline **Name** field and a **read-only Email** row with a lock
    - the footer "Your email is used to sign in and can't be changed here."
    
    It's built on the new **`SettingsFieldRow`** (`components/settings/`): a fixed-width label, the input, and a ✕ clear button. It has the same forwarded-ref and props-spread contract as `Input`, so it works as a `Controller` target. `readOnly` shows text plus a lock. It replaced `modal/edit-profile.tsx`.

  - **`settings/injury-info.tsx`** (design: `assets/possible-app-design/injury`) is a pushed page. It has:
    - **a healing hero card:** "Day N of healing · Counting from …", where N is `daysSince(healing_started_on) + 1`, the same count as Home's pill. It's **hidden** while no healing date is set.
    - **a Dates card** with `SettingsDateRow`s for "Injury happened" and "Healing started".
      - Both dates are `null` until set; they never default to today. An empty pill reads "Add date" / "Pridėti datą" in `accent` green on `accentMuted`.
      - The injury date is capped at today. The healing date must fall between the injury date and today.
      - Moving the injury date past the healing date **clears** the healing date, in the same save.
      - **`SettingsDateRow` uses the shared `AppDatePicker`, not `SettingsPickerRow`** (see Date pickers under Reusable Form Input). Confirm saves immediately.
      - The pill text is formatted with date-fns `d MMM yyyy` ("19 spal. 2026"), not `Intl`. `Intl.DateTimeFormat('lt-LT', { month: 'short' })` gives "2026-10-19" in ICU.
    - **Its header** is titled "Trauma" / "Injury", with a chevron-only back button in `colors.accent`. On iOS that's a per-screen `unstable_headerLeftItems` override of the default "‹ Settings" item.
    - **a "What happened" `SettingsTextArea`**, with a 500-character counter and the Done keyboard bar.
    - **auto-save:** dates save on Done, and the description saves 800ms after typing stops, on blur, and when leaving the page. A "✓ Changes save automatically" / "Saving…" status line sits underneath.
    
    The Home "Set healing date" pill now links straight here, instead of to the Settings tab.
  - **Shared building block:** `SettingsPickerRow` is the chip + inline native picker (`mode: 'date' | 'time'`), now used only by `SettingsTimeRow` ("HH:mm", clamped). `SettingsDateRow` has its own modal picker (see Injury info).

  All settings sub-pages are now in this design.
- `expo-notifications` is registered as an Expo config plugin in `app.json` alongside `@react-native-community/datetimepicker`.

## Local data after sign-out
- On `SIGNED_OUT` (sign-out and account deletion) `useSession()` calls `clearUserData()` (`src/store/clearUserData.ts`): it removes every cached query except `session`/`passwordRecovery` and resets the persisted per-user stores (wrap, health, training, physio notes). Theme, language, haptics, sounds and the per-user-keyed journey store stay. A new persisted store that holds user data must be added to `clearUserData`.
