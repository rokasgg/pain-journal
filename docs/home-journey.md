# Home screen and new-user journey

Read this when working on Home, unlocks, the welcome guide or the care step. The global rules are in CLAUDE.md.

## New-user journey (`src/lib/journey.ts`, `src/hooks/useJourney.ts`)
- **It replaced a spotlight/coach-mark tour**, which the user didn't like and which was deleted entirely. New users get **progressive unlocks** instead of every feature on day one.
  - **Milestones** count **logged days** (distinct `checkin_date`s, backfills included), not calendar time, so the reward is tied to showing up:
    - `history` at 3 days
    - `insights` and the `careStep` at 7
    - `reports` at 14
  - The logic is `getJourneyState()`, tested in `journey.test.ts`.
  - `useJourney()` reads `useCheckinDays(365)` (`src/hooks/useCheckins.ts`): a narrow `select('checkin_date, type')` query shared with `useOakStage` and `useCheckinCelebration`, so Home never pulls a year of full rows just to count days. Its key sits under `['checkins','history',userId]`, so saves invalidate it. **While loading it reports everything unlocked**, so existing users never see locks flash on before their data arrives.
- **Locked tabs are shown, not hidden.**
  - History and Insights render a `lock-closed` icon and a muted label.
  - The `screenListeners.tabPress` in `(tabs)/_layout.tsx` calls `e.preventDefault()` and opens **`UnlockProgressSheet`** (`src/components/journey/`). That's a bottom sheet built from the mockups in `assets/possible-app-design/message`, and it replaced a plain `toast.info`.
    - **It has two states, driven by `loggedToday` (morning or evening done today):**
      - **Not logged today:** "N days until History", a segmented bar (one segment per required day) with today's segment as a **dashed** outline, "Log today" / "Later".
      - **Logged today:** "Today counts" with a ✓ badge on the user's current `OakTree`, "Got it".
    - **"Log today"** closes the sheet's real `<Modal>`, then opens the "now" check-in after ~300ms, to avoid the Modal-vs-navigation race.
    - **Lithuanian copy** comes verbatim from the mockups. The feature names need case ("Iki Istorijos", "Iki Įžvalgų"), so each feature has whole keys under `journey.sheet.*` rather than a `{{feature}}` slot.
  - The routes themselves still work by direct navigation.
- **The full-screen welcome guide** (`src/components/home/WelcomeGuide.tsx`) is the "how this works" moment: the three daily actions plus a preview of the first unlocks.
  - It's a real `<Modal statusBarTranslucent>`, so it covers the tab bar.
  - It auto-opens **once per account, on that account's first time in the app, whatever its data**, via `useJourneyStore.welcomeSeenBy` (user ids). It's keyed per user, not per device, so a second person signing in on the same phone also gets it. An earlier version only opened while History was still locked, so accounts that already had data never saw it. Straight after onboarding it waits for the fade into Home first (see Success Animation → onboarding).
  - **It ends on the first real step, not just a close.** Home passes `nowAction` (`getNowAction`, the same rule as the glowing Start pill). That row gets a "Now · under a minute" tag, and the primary button is "Start my morning/evening check-in": it fades the modal (no morph), marks the guide seen, then pushes `/checkin/<type>` after 300ms, like `UnlockProgressSheet`'s "Log today". "I'll look around first" is the old morph-into-the-card close. With nothing due (`nowAction` null), it's the single "Let's start" button as before. Replays from the card behave the same way. Its "first unlocks" section only lists milestones still locked, and is hidden when none are. With no progress card on screen to collapse into (everything unlocked), closing just fades.
  - **"Let's start" morphs the panel into the Home progress card.** A single Reanimated frame (`top/left/width/height/borderRadius` shared values) animates to the card's `measureInWindow` rect, after the content fades. Then the modal closes over the real card, which sits in exactly that spot.
  - Tapping the card replays it: `expandFromTarget` makes it grow out of the card. The first automatic open just appears full screen.
  - Writes from JS use `.set()`, not `.value =`.
  - With reduced motion it only fades.
- **Home `JourneyCard`** is either:
  - **a one-time, glowing "✨ New: …" card** per newly reached milestone (Open + dismiss, `haptics.success()`). The care step has its own card, so it isn't announced here.
  - **the compact unlocks card:** per still-locked milestone (max 2, care step excluded), a lock, the label, a **segmented** bar (one segment per required day, logged days filled), and "N days left" (`journey.daysLeft` + `formatDayCount`). It has no header row, matching the design, and is tappable to reopen the guide.
  
  It hides once everything is unlocked and announced.
- **"Now" action, glow and first-day evening** (`src/lib/checkinTiming.ts`, tested):
  - `EVENING_UNLOCK_HOUR` (16) lives here, and `useTodayStatus` imports it.
  - `getNowAction()` is morning before 16:00 and evening from 16:00, or nothing if that one is done. **A missed morning is never nudged in the evening.**
  - `GlowPulse` (`src/components/ui/GlowPulse.tsx`) is a soft breathing halo around **exactly one element at a time**: the "now" check-in card, or the "✨ New" card. One glowing thing is what makes the glow mean "this one".
    - It's an absolute `rounded-2xl` layer behind the child, with a green `boxShadow` blur drawn outside the card's edges. Only its opacity animates.
    - **No outline ring and no scaling.** The first version was an offset `border-2` ring that pulsed in size; it read as a jittery second border and was rejected as ugly.
    - `boxShadow` is cross-platform because the app runs on the New Architecture (RN 0.86).
    - It honours reduced motion with a static halo.
  - `isMorningOptionalToday()`: a brand-new user (0 logged days) after 16:00 sees the morning card muted as "Optional today", still tappable and never blocked, and the welcome says to start with this evening.
- **"Already announced" is persisted per device** in `useJourneyStore`. Its `initialize()` runs once per device and silently marks everything *already* unlocked as announced, so existing users don't get a flood of "New!" cards.
- **The care step** (`CareStepCard`, a Home card, never a modal) asks "Do you know what's causing your pain?" once `careStep` unlocks. Its three answers are saved to `profiles.care_status`/`care_status_answered_at`:
  - **`with_professional`** also sets `training_enabled: true`.
  - **`just_tracking`** sets it to `false`.
  - **`not_yet`** shows a recommendation to see a physio or doctor, with the prepared physio summary (or History when AI is off). It's re-asked after 14 days (`isCareStepDue`).
- **The app must never suggest a diagnosis.** That's an explicit product decision: it's medical-device territory, and a wrong guess about pain can hurt someone. Always point to a professional plus the summary instead.
- **Training gating:**
  - Gated on `trainingEnabled` from `resolveTrainingEnabled()`: an explicit `profiles.training_enabled` wins. Otherwise it's on for users who already have routines or picked `primary_goal: 'track_exercises'` in onboarding, which also saves `training_enabled: true`. So existing users keep everything.
  - What it gates: `CheckinStatusCard`'s Training row and `WeekCard`'s training row and weekly goal, and the evening check-in's training step; Insights' Training section (`InsightsTrainingCard`) and its Physio section (`PhysioCard`, "Physio visits" row (also shown when `care_status === 'with_professional'`).
  - A Settings switch, "Training & physio features", sets it explicitly.
- Columns come from `supabase_journey_migration.sql` (repo root; run once in the SQL editor).

## Home screen (`src/app/(tabs)/index.tsx`, design: `assets/possible-app-design/home`)
- **Order, top to bottom** (the user's choices):
  1. **header:** the date on its own line ("Trečiadienis, spalio 21 d.", `formatHeadingDate`), then a big "Today" with the `DaysSinceHealing` chip on the same row. The date has its own line so it never wraps next to the chip.
  2. **`CheckinStatusCard`**: today's job, so it's first.
  3. the **red outlined "⚡ Log a flare-up"** button. It's **kept high on purpose**: someone in a flare needs it fast, not after scrolling past stats.
  4. the temporary prompts: `CareStepCard`, `WrapReadyCard`
  5. **`WeekCard`** ("This week"). It's passive info, so it sits lower.
  6. **`JourneyCard`** (unlocks), **last**. It renders nothing once everything is unlocked and announced.
     - It's usually below the fold now, so `WelcomeGuide`'s `measure()` treats a card that isn't fully on screen as missing. The guide then just fades instead of morphing into an off-screen rect.
- **There's no separate oak card any more. The oak lives in the header badge** (`DaysSinceHealing`):
  - **Once a healing date is set**, it's a plain badge to the right of "Today", vertically centred with it. It has no background, ring or clip: the current-stage icon oak at 40pt, then the healing day as a big number (22pt bold) over "day of healing" / "gijimo diena" (13pt).
    - The day is `daysSince(healing_started_on) + 1`. It never resets and doesn't depend on check-ins.
    - Tapping opens Injury info. There's no oak sheet yet. The accessibility label is "Gijimo diena 21. Ąžuolas: Sodinukas."
  - **A ring for today's check-ins, plus a tinted, clipped circle, was tried and removed** as too busy. If it ever comes back, every react-native-svg `<Circle>` needs `fill="none"`, or it fills black.
  - **Watering hook:** the 40pt oak box registers its ref in **`useOakBadgeStore`**, so a future fly-in can `measure()` it. The watering overlay doesn't fly into it yet. When the celebration ends (`useCelebrationStore.visible` going false), the badge bounces 1 → 1.08 → 1 (250ms), or doesn't with reduced motion.
  - **Before a date is set**, it shows the old leaf pill, "Set healing date" / "Nurodyti gijimo datą".
  - The hidden dev long-press, which previews the watering celebration, is on the badge.
- **`CheckinStatusCard`** has both check-ins in **one card**:
  - an amber sun / indigo moon tile per row
  - **done:** a filled ✓ and "Done". It's deliberately **not tappable** (explicit decision).
  - **evening before 16:00:** a small muted "nuo 16:00" on the right (no pill, no live countdown), and the tile + title dimmed to 0.65 opacity (`LOCKED_OPACITY`; 0.6 put the title just under 4.5:1) so only the morning reads as actionable. Don't go much lower: it looks broken. **Small secondary text on Home uses `text-strongGray dark:text-gray`**: bare `text-gray` (#8e8e93) is only 2.95:1 on the light surface.
  - **ready:** a "Start" pill, and the whole row is tappable
  - **Both rows share the card's single background, with no per-row tint.** A green row tint was tried and rejected as ugly, because it split the card into two backgrounds. Instead, **the check-in due right now** (`getNowAction`) gets a glowing Start pill: `GlowPulse` with `radiusClassName="rounded-full"`, plus a white `Shimmer` band that sweeps across it every ~3s. With reduced motion, the halo stays static and there's no shimmer.
  - The row divider is switched through `style` (`borderBottomWidth`), not a class swap, because `isLast` flips when the training row appears after the profile loads. The card has no per-minute timer: the hour comes from `useTodayStore.clock`, which changes on resume and at the 16:00 unlock.
  - Rows are `items-center`, so the icon tile is vertically centred against the text and the accessory.
  - The first-day-evening "optional morning" behaviour is unchanged.
- **`WeekCard`** (`src/components/home/WeekCard.tsx`) is **the one week grid on Home.** It replaced `CheckinWeekCard` and `ExerciseWeekCalendar` ("Pratimai šią savaitę"), because two cards with a Mon–Sun row each made users work out which week was which. Don't add another weekday row to Home; add a row to this grid.
  - Mon–Sun, one dot per row per day: ☀️ morning, 🌙 evening and, when `trainingEnabled` (`showTraining`), 🏋️ training (a green `barbell`). Today is framed across all rows. **The header is only "This week" and "N of 14 check-ins"**: the training goal is *not* repeated here (it was shown three times).
  - **"Not yet today" is a dashed outlined circle on all three rows** (a plain one was tried and the user preferred the dashed). **Future days' empty dots are fainter than missed days'** (`FUTURE_FACTOR` 0.4), so the past reads "empty" and the future "not yet". Weekday letters use colour (`strongGray`/`gray`), not an opacity fade, for contrast. **The training row's empty-slot dots are much fainter than the check-in ones** (`TRAINING_PLACEHOLDER_OPACITY`, 0.35 vs 1), so an on-track 3-a-week week doesn't look like a row of misses.
  - **There's no legend.** Small row icons (sun, moon, barbell) start the rows, in a leading column that mirrors a day column's geometry so they line up with the dots. The old orange/blue legend described colours the dots never had, since every dot is green.
  - Its logic is `buildCheckinWeek()` in `src/lib/checkinWeek.ts` (tested), fed by `useCheckinHistory(30)`.
  - Every dot state (grey / dashed "today, not yet" / filled) is a stacked layer shown via opacity, so logging a check-in never swaps classes on a mounted element.
