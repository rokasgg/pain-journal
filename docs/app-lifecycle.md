# App lifecycle and splash

Read this when working on app resume, the day-change logic, the iOS privacy cover or the splash screen. The global rules are in CLAUDE.md.

## App resume (`src/hooks/useAppLifecycle.ts`, `src/store/useTodayStore.ts`)
- **Bug this fixes:** an app left in the background overnight came back still showing yesterday's check-ins as done. The cause was that render code called `todayLocalDate()`, which nothing re-ran (and the React Compiler caches it). Also, TanStack Query had no focus signal on React Native.
- **In render code (components and hooks), use `useToday()`, never `todayLocalDate()`.** `useTodayStore` holds `today` plus `clock` (the last clock read). Hour-based UI reads `new Date(clock)`; that's how `useTodayStatus` derives `eveningUnlocked`. Event handlers, `mutationFn`s, `useState` initialisers and pure libs can keep `todayLocalDate()`, because they read the clock when they run.
- **`useAppLifecycle()`** is called once in root `_layout.tsx`. On `AppState` changes it:
  - calls `focusManager.setFocused` on every change, so stale queries refetch on resume
  - refreshes the store when the app becomes active
  - **if the day changed while the app was away** (signed in, outside `(auth)`/`onboarding`), runs `router.dismissAll()` and navigates to `/` (the Home tab itself, not whichever tab was last open). That's the user's choice: same day, nothing moves; no splash either way.
  
  A timer also refreshes the store at midnight and at `EVENING_UNLOCK_HOUR` while the app is open (`msUntilNextHour` in `dates.ts`).
- **`src/lib/supabase.ts` starts and stops `supabase.auth` auto-refresh on `AppState`** (Supabase's React Native guidance), so the first request after hours in the background doesn't use an expired token.

- **Privacy cover in the iOS app switcher** (`modules/privacy-cover/`, a local Expo module that Expo autolinks from `modules/`; it has no JS API):
  - **What it does:** it covers the app with the launch splash while the app isn't in front. That's the `SplashScreen` storyboard that expo-splash-screen generates from `app.json`, so it changes when the splash config changes. The switcher card then never shows pain data, symptoms or the chat.
  - **How:** an `ExpoAppDelegateSubscriber` adds the cover to the key window on `applicationWillResignActive`, with no animation, and fades it out on `applicationDidBecomeActive`.
  - **It's native on purpose.** A React overlay can miss the snapshot, and it can't cover native modal sheets.
  - **It also shows** under Control Center, Notification Center and system alerts. That's intended, and it's what banking apps do.
  - **Changing it** needs a native rebuild.
  - Android isn't covered yet: the only option there, `FLAG_SECURE`, also blocks screenshots.
  - `expo-screen-capture`'s `enableAppSwitcherProtectionAsync` was considered and rejected: it's a light-only blur that fades in, and it doesn't cover sheets.

## Splash Screen (`src/components/AppSplashScreen.tsx`)
- Root `src/app/_layout.tsx` shows `<AppSplashScreen />` (not a bare `ActivityIndicator`) until `showSplash` clears — `showSplash = isLoading || profileLoading || todayLoading || !minTimeElapsed`, i.e. session load, the first `useProfile()`/`useTodayCheckins()` fetch, AND a 3-second minimum timer (`MIN_SPLASH_MS`) must all finish. Calling `useProfile()`/`useTodayCheckins()` directly in `RootLayoutNav` isn't just for the loading flag — since both hook to the same `['profile', user?.id]`/`['checkins', 'today', ...]` query keys `Home` uses later, this doubles as a prefetch: by the time the splash dismisses, Home's cache is already warm and shows no loading flash of its own.
- Two-stage splash handoff, per Expo's standard pattern: `SplashScreen.preventAutoHideAsync()` is called at module scope (top of `_layout.tsx`, outside any component) so the *native* splash (the static image from the `expo-splash-screen` config plugin) stays up; `SplashScreen.hideAsync()` is called in a mount-only `useEffect` in `RootLayoutNav`, right as `<AppSplashScreen />` starts rendering underneath — so the swap from native → custom JS splash has no blank-white gap. `app.json`'s plugin config `backgroundColor`/`dark.backgroundColor` are kept in sync with `theme.ts`'s `background`/`backgroundDark` for the same reason (avoid a color flash at handoff).
- `AppSplashScreen.tsx` shows a fading-in stage-5 `OakTree` (the user's own stage isn't known yet) above the app name. It used to be an animated flower in a `WebView`; that art and `flowerJumpSvg.ts` are deleted.

## Profile load failure
- If a signed-in user's profile can't be loaded (offline cold start, server error) `useProfile()` reports `isError` and the root layout shows `ProfileLoadError` (retry) instead of treating it as "not onboarded": finishing onboarding would overwrite the real profile, including the AI consent flag. A genuinely missing row (no error) still goes to onboarding.

## Network awareness
- `utils/network.ts` (the only importer of `@react-native-community/netinfo`, loaded with a guarded dynamic import) feeds TanStack's `onlineManager`. Offline, queries pause instead of failing; they resume and fetch when the connection returns.
- A paused profile query counts as a failed load (`isPaused` in `useProfile`), so an offline cold start shows `ProfileLoadError` at once and continues by itself when back online. Never treat a missing profile as "not onboarded".
- Needs a native rebuild (new native module). The 5 s splash cap stays as the fallback for "connected but unreachable".
