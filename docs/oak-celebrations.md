# Oak mascot and celebrations

Read this when working on the oak, the check-in complete screen or the training celebration. The global rules are in CLAUDE.md.

- **Oak tree mascot** (`src/components/OakTree.tsx`, `src/lib/oak.ts`, `src/hooks/useOakStage.ts`) replaced the flower, which had a rolling 0–10 health score that wilted. **The oak never regresses or wilts**, by explicit decision: missed days only pause its growth.
  - **Its stage comes from logged days** (distinct `checkin_date`s, the same count as the journey unlocks), via `getOakStage()` (tested): 0 → 1 Acorn/Gilė, 1–2 → 2 Sprout/Daigas, 3–6 → 3 Sapling/Sodinukas, 7–13 → 4 Sturdy oak/Tvirtas ąžuolas, 14+ → 5 Mighty oak/Ąžuolas galiūnas. Training no longer affects it.
  - **`useOakStage()` returns `stage: null` while loading.** Callers render a fixed-size empty box instead, so the tree doesn't mount as an acorn and visibly "grow" on every launch. Don't use `useJourney().state.loggedDays` for this, because it reports `MAX_SAFE_INTEGER` while loading.
  - **The art lives in `assets/oak/`** as two sets, imported as components via **`react-native-svg-transformer`**. `metro.config.js` sets `babelTransformerPath` and moves `svg` from `assetExts` to `sourceExts`, and `src/types/svg.d.ts` types the imports. It composes with NativeWind, which wraps `transformerPath` instead.
    - `oak-1…5-*.svg`: the **scene** set, 120×160, stages to scale on one ground line.
    - `oak-icon-1…5-*.svg`: the **icon** set, 64×64. It's a redraw where every stage fills the tile; the acorn and sprout are drawn big, and all stages share a ground line at y≈58.
    - The originals are in `assets/possible-app-design/new app icon` and `…/tree icons`.
    - **The icon set exists because the scene art at 56–64pt left the acorn as a speck at the bottom of a mostly empty box.** About 80% of the stage-1 canvas is empty sky, which made the Home card too tall.
  - **`OakTree` takes `variant: 'scene' | 'icon'`** (default `scene`) and renders in a fixed box: `size × size·160/120` for scene, `size × size` for icon.
    - **Use `icon` for small spots**, meaning the Home header's healing chip (30, inside the check-in ring) and `UnlockProgressSheet` (64). Use `scene` where height should show growth.
    - A stage change crossfades old → new over 300ms, with the new one scaling 0.96 → 1 from the bottom centre. The outgoing stage is derived during render, not in an effect.
    - With reduced motion, only the fade plays.
    - **It has no celebration animation any more.** The `watered` prop and `oak-water-overlay.svg` were removed; the animated oaks are `src/components/oak/` (below). A full `oak-watered.svg` drawn as a sapling was tried before that and deleted: crossfading to it made a mighty oak briefly shrink, which broke the never-regresses rule.
  - **WebView gotcha (for any future WebView; the last one, `ExerciseWeekCalendar`'s flame, is gone):** don't add `alignItems`/`justifyContent` to a `View` wrapping a `flex: 1` `WebView`. It collapses to zero width, because the default `stretch` is what gave it a width. Give the `WebView` an explicit `width: '100%', height: '100%'` instead.
  - It's used in the Home healing chip, the splash (stage 5), `UnlockProgressSheet`, `OnboardingIntro` (stage 1) and the Wrap intro slide. Its accessibility label is `oak.a11y` ("Ąžuolas, Gilė").
- **Animated oak** (`src/components/oak/`): vector only (react-native-svg + Reanimated + `haptics`), with no GIF or Lottie. **There is one oak**, and its stage is always `getOakStage` (logged check-in days). Two moments draw it:
  - **Check-ins: `CheckinSkyScene`**, used by the check-in complete screen (below). The user picked a sun & moon metaphor, meaning "you showed up today", after the old single falling drop looked bad.
    - **Morning:** the sun rises from behind the ground line, with slowly turning rays and a warm glow behind the crown.
    - **Evening:** a crescent moon drifts in, six stars twinkle, and fireflies wander around the crown.
    - **`dayComplete`:** the evening scene, plus a small sun sinking out of the lower left first.
    - The oak reacts at `CELEBRATION_PEAK_MS`.
    - On a milestone (`stageAfter > stageBefore`), **`OakGrowthLayer`** grows it at peak + 400ms: the old stage wiggles and shrinks, a white flash, the new stage springs in (0.5 → 1.12 → 0.96 → 1), and 8 oak leaves burst out.
    - **The scene has no sky box of its own.** `WateringCelebrationHost` paints the whole screen with `useSkyColor(variant)`: warm for morning, cool for evening and day complete. A rounded sky square inside the page was tried and looked unprofessional. The crescent is a pale disc with a sky-coloured disc over it, so the screen behind it must stay that exact colour.
    - Sky colours are SVG fills, so they live only in `theme.ts` (`sky*`, `sun*`, `moon`, `star*`, `firefly*`), picked by `useColorScheme`.
  - **Training: `WateringCelebration`**, after `training/log.tsx` saves. It replaced that screen's success toast.
    - The soft-blue can tips in, five drops fall, splash rings appear, the soil darkens, the oak reacts, then "Watered!".
    - Then, **only once the can has gone** (t=2100) and after a short pause, the row (`WeeklyDrops`, no card; one drop per goal step, filled = a training day, outline = not yet, "+N" beyond the goal) fades in with the earlier drops, then the newest drop pops in **last** with a halo and 8 sparks (`Burst.tsx`, scale 0.6 → 1.15 → 1, light haptic), then the text.
    - **Watering never changes the stage.** An earlier version had its own stage thresholds on a second oak; it was merged by explicit decision, because two oaks showed different stages.
    - `buildTrainingCelebration()` (`oakConfig.ts`, tested) takes the stage and this week's count, captured **before** the save, for the same refetch reason as the check-in `capture()`. A second workout the same day adds no day.
    - It's shown by `TrainingCelebrationHost` (root, a plain overlay, never `<Modal>`) from `useTrainingCelebrationStore`, then `router.back()`.
    - **Not wired into the evening check-in's `RoutineTrainingStep`**, which keeps its toast, because the check-in's own celebration follows a moment later.
  - **Stage art:**
    - `stages/Oak*.tsx` are the five `assets/oak/oak-N-*.svg` scene files, with paths and colours unchanged, keyed by `OakStage` (`OAK_STAGE_COMPONENTS`, `OAK_STAGES` with soil, crown, reaction and watering layout).
    - Parts are wrapped in `AnimatedG`: body (everything but the ground shadow) and a `soilWet` copy, plus the acorn, the leaf groups, canopy back/front, or the Mighty acorns.
    - They take `anim: OakAnimValues` (`oakAnim.ts`), so the parent drives every part.
    - **Transforms are the native `matrix` prop**, built by `pivotMatrix()` with an explicit pivot and passed through `gMatrixProps()`. `matrix` isn't in the public `GProps` type, hence the cast. On Fabric, Reanimated sends animated props straight to the native view.
  - **Timing and motion:**
    - Timelines live in `oakTimeline.ts`: reactions, the ±1.2° idle loop, and `settle`.
    - Tap anywhere to skip to the end state; the loops keep running.
    - Reduce Motion shows the end state: no can, drops, flash, burst or wandering.
    - The only JS-side work is haptic timers and one `done`/`skipped` flag.
  - **Dev preview:** `src/app/dev/oak-celebrations.tsx` (registered only under `__DEV__`, Settings → "Oak celebrations"). Pick a moment (Morning / Evening / Day complete / Growth / Training) × a stage, with Replay; tap the scene to test skip.
- **Check-in complete screen** (`src/components/WateringCelebrationHost.tsx`, `src/store/useCelebrationStore.ts`, `src/lib/checkinCelebration.ts`). It's the Duolingo-style moment after a *new* check-in, and it replaced both the success toast and the old 3-second auto-dismissing watering overlay, so finishing is one moment, not two.
  - **Wiring:**
    - `checkin/[type].tsx` (including late logging) and `checkin/backfill.tsx` use `useCheckinCelebration()`.
    - `capture()` runs right **before** the upsert. It snapshots the `useCheckinHistory(365)` cache, because the save invalidates it and a refetch landing first would make the new check-in look like it already existed.
    - `celebrate(type, date)` runs in `onSaved`, before `router.back()`.
    - `checkin/edit/[id].tsx` deliberately keeps its toast and gets no celebration.
  - **What's shown comes from `buildCelebration()`** (pure, tested):
    - `isNewDay` (an evening after that day's morning isn't a new day, so the screen says "This day already counts ✓")
    - `daysBefore` → `daysAfter`
    - the oak `stageBefore` / `stageAfter`
    - `newlyUnlocked` (the care step is never announced)
    - `next`, the next unlock, drawn as a segmented bar with "N more until …"
    - `anniversary` (`ANNIVERSARY_DAYS`: 30/60/100/200/365)
    - `dayComplete` (the headline becomes "Day complete")
    - `tier`: `'milestone'` when the oak grew, something unlocked, or a round number was hit

    With the history not loaded at save time, `progress` is `null`, and the screen shows only the oak, the headline and Continue, never a wrong number.
  - **The sequence is phase timers off `CELEBRATION_PEAK_MS`**, with the visuals in `CheckinSkyScene` (see Animated oak):
    1. the sun rises, or the moon comes in
    2. the peak: the oak reacts, the chime, the headline and a rotating warm sub-line
    3. +400ms: on milestones, `OakGrowthLayer` grows the oak and the "✨ New: …" pills appear; the progress card appears
    4. +900ms: the day number pops up by one and the new bar segment fills
    5. +1400ms: Continue

    A tap anywhere skips to the end; after that, a tap closes it. **It stays up until Continue**: there's no auto-dismiss.
  - **No progress card.** Under the subtitle, every variant (morning, evening, day complete) shows a card-less `DayStats` block:
    - the day count at 56pt bold with tabular numbers, which pops up by one on a new day
    - "days logged", pluralised via `pluralCategory()` + `celebration.daysLoggedLabel.{one,few,many}`; the number and label are one accessible element
    - when the day was already counted, a green ✓ "This day already counts"

    The next-unlock bar (`NextUnlockRow`) sits below it, also card-less, only while an unlock is left. The label grey is `#5C5C66` / `#B4B6C8` for ≥4.5:1 on both skies. The white card was rejected as looking out of place on the sky background.
  - **Bar segment fills are mounted layers, never class swaps** (the NativeWind remount gotcha).
  - **Tone:** it only celebrates showing up. No pain comparisons, no streaks, nothing about missed days.
  - **It's still a plain in-tree overlay, never RN's `<Modal>`:** it goes up exactly as the check-in screen pops, which is the Modal-vs-navigation race. It's mounted at root after the Stack, so it covers the tab bar.
  - **The very first check-in (`progress.isFirstEver`: a new day with 0 logged days before it) continues to a second page, `NextUpPage`, instead of closing.** It gets its own sub-line ("The first one is the hardest") and then a "What's next" page: when the next check-in opens (evening from `EVENING_UNLOCK_HOUR`, "already open" for a morning logged after it, or tomorrow morning). Unless `reminder_settings.push_enabled` is already true, it adds a reminder offer: "Remind me" asks for notification permission and upserts `push_enabled: true` with `DEFAULT_MORNING_REMINDER`/`DEFAULT_EVENING_REMINDER` (`utils/notifications.ts`, shared with Settings → Notifications). Root `useSyncReminderNotifications()` then schedules them. **Nothing else offers reminders**, so this is how a new user gets them. Denied or failed outcomes show **inline, never as a toast**, because `ToastModalHost` renders under this overlay. That page has no tap-anywhere close; its bottom button reads "Not now" until reminders are on.
  - Home's badge still bounces when `visible` goes false.
  - The dev long-press on the badge calls `previewCelebration()`, which alternates a normal day 5 with a milestone day 3.
  - Watch for flare-ups: `flare-up/new` must never call this.

## Training celebration extras
- `buildTrainingCelebration` also returns `goalReached` (this workout is the one that crossed the weekly goal: `weekCountBefore < goal <= sessions`; later workouts and same-day repeats never re-award) and `painDrop` (only when pain went down; equal or higher shows nothing).
- **Weekly goal reached = a new acorn that falls from the tree.** On `goalReached` the acorn comes **before** the drops (T.goal in `WateringCelebration`: breath, acorn, fall, land, then the row and the newest drop's burst, then the text). The tree breathes (scale 1.03, bottom-centre); then the acorn appears on the canopy at `NEW_ACORN_SPOTS[stage]` (percent of the tree image, `oakConfig.ts`), hangs a moment, falls in an arc to the ground beside the trunk (`acornLanding()`), bounces once, glows where it lands (success haptic) and **stays on the ground**. It used to stay on the canopy, which looked wrong because the tree sways. It is drawn inside the tree's own `<Svg>` as an `AnimatedG` (an overlay view never stayed visible), with the shapes from `AcornGlyph`, identical to the Mighty oak's acorns. Then the title "Weekly goal reached" and an "N acorns collected" pill fade in. Only the Mighty spot was chosen on the art; the other stages are estimates. Below the goal the title stays "Watered!" with "N more to your weekly goal"; above it, "Above goal: 4 of 3" and no acorn (one per week). Reduce Motion: the acorn is simply there on the ground and, like the text and the row, fades in. The medal is gone.
- **An acorn is a week that met the weekly goal**, computed (not stored) by `acornCount(logs, goal)` in `trainingInsights.ts` from the last year of logs; there is no goal history, so every past week is judged against the current goal. `useAcornCount()` (`hooks/useWeeklyTraining.ts`) exposes it for Home. `training/log.tsx` captures it before the save and `buildTrainingCelebration` adds 1 when `goalReached`.
- No streak or "weeks in a row" is shown, by design. Preview: dev oak-celebrations screen, "training" moment (shows the goal + pain-drop variant). Test with `npm run seed:user -- --days 60 --week-trained 2`.
- After saving a workout, `training/log.tsx` goes to Home (`router.dismissTo('/')`) and the celebration plays over it, instead of returning to the exercise list.
