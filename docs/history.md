# History tab and charts

Read this when working on History, the calendar, late logging or the pain chart. The global rules are in CLAUDE.md.

## History tab (`src/app/(tabs)/history.tsx`)
- **Header:** a big "History" / "Istorija" title (`text-4xl`, the same as Settings), with an `IconSegmentedControl` on the right (`src/components/ui/`).
  - It switches between a chart icon (**Charts**, the old Overview) and a calendar icon (**Calendar**). It's 48×38 segments on a `segmentTrack` track, and the selected one is a white pill with a shadow and an `accent` icon. The pill is an always-rendered layer, so there's no class swap.
  - **The view lives in `useHistoryViewStore`** (plain, non-persisted). It survives leaving the tab, and a fresh launch opens on Charts.
  - **The old "+" menu (past entry / flare-up) and the Overview/Calendar text segmented control were removed.** `checkin/backfill.tsx` still exists but nothing links to it. It allows any past date and doesn't set `logged_late`.
- **Charts** (stat tiles, `PainTrendChart`, metric and period switchers, Wraps) is unchanged except for colours: every light-blue `primaryMuted` control here now uses `bg-segmentTrack` with a white (`bg-surface`) selected segment.
  - **The range switcher (Week/Month/All) and the metric chips (Pain/Stiffness/Mobility) follow the same no-class-swap rule.** Each has an always-rendered `bg-surface` pill layer shown via `style={{ opacity }}`. The label keeps `text-black dark:text-white` and is dimmed to 0.6 opacity when inactive: `useColorScheme()` must not drive styling (docs/ui.md), so the inactive colour can't be a separate token.
- **Calendar** is `HistoryCalendar` (controlled: `visibleMonth`, `selectedDate`), then `SelectedDayPanel`.
  - **The grid:**
    - Mon-first, with the month title from `formatMonthTitle` ("2026 m. spalis"). › is disabled on the current month.
    - Per day: a 36pt circle tinted by average pain (`painTint()` in `src/lib/historyCalendar.ts`, tested: 0 / <4 / <7 / ≥7), two 5pt dots for morning and evening, a red ⚡ badge for flare-ups, a 2pt accent ring on today, and a solid accent circle when selected.
    - **The dots only show from the user's first check-in on** (`firstCheckinDate`) and never on future days.
    - **All per-day state is applied through `style`, never className**, because of the NativeWind remount gotcha.
    - Each cell has a full screen-reader label ("Spalio 19 d., vidutinis skausmas, rytas įrašytas, …").
  - **Selection:** today is selected by default. Changing month keeps the selection only if it's in the shown month; otherwise nothing is selected and the panel hides.
  - **`SelectedDayPanel`:**
    - the heading date, plus "vid. 6/10"
    - morning and evening cards: logged ones open `history/[kind]/[id]` (unchanged, and its lookback is now 365 days to match the calendar), with an "įrašyta vėliau" tag when `logged_late`
    - a flare-ups card ("Paūmėjimų nebuvo" when there are none)
    - the day's notes
- **Late logging** (`src/lib/lateLogging.ts`, tested). `getSlotStatus()` returns one of:
  - `logged`
  - `canLogNow`: today, missing, open. This is the normal flow, "Įrašyti". The spec didn't cover this case; it was added.
  - `canLogLate`: yesterday or the day before, missing. Shows "Įrašyti vėliau" plus "Galima iki šiandien/rytoj 23:59…". Nothing older is allowed.
  - `opensLater`: today's evening before `EVENING_UNLOCK_HOUR`.
  - `missed`, `future`

  **How it saves:**
  - The button opens **`checkin/[type]?date=yyyy-MM-dd`**. That screen re-checks `canLogLate` and refuses to overwrite an existing entry.
  - It skips the flare-up follow-up and the routine step, because both are about today, and shows a "logging late" banner.
  - It saves the real `checkin_date`/`type` plus **`logged_late: true, logged_at: now`**. The columns come from `supabase_late_logging_migration.sql` (repo root; run once).
  - Edits don't send these fields, so an edit keeps the flag.
  - Late entries count as normal logged days (oak, unlocks). The existing `['checkins', …]` invalidation refreshes the calendar, the Home week card and the oak.
  - The window is client-side only; there's no DB constraint.
- **Tab bar:** History uses the filled `calendar` icon and changes colour like the other tabs. It had a `historyTabTint` pill and an outline icon, which made it look different from the rest; both were removed.

- Charts use `victory-native` (`CartesianChart` + `Line`) with `@shopify/react-native-skia` as its native peer — added specifically for `PainTrendChart`/`TrendSparkline`. Data arrays passed to `CartesianChart` need an index signature (e.g. `interface ChartPoint extends Record<string, unknown> { ... }`) or TS rejects the generic.
- **`PainTrendChart` (History tab) buckets its data and must never unmount on a range switch.** `history.tsx` no longer runs a per-range `useCheckinHistory(rangeDays)`/`useFlareUps(rangeDays)` query: each range had its own query key, so switching briefly returned `[]`, which blanked the stat tiles and made the chart `return null` (the flicker). It filters the existing 365-day calendar fetch client-side with `rangeStartDate()` instead, and passes the chart the full `allCheckins` plus `range: 'week' | 'month' | 'all'`. Bucketing lives in `src/lib/painTrend.ts` (`buildTrend`, pure, `today` injected, tested in `painTrend.test.ts`): Week = 7 daily points with dots, Month = 30 daily points with only the latest point highlighted, All = starts at the first check-in and picks day/week (Monday-start)/month buckets by span (≤45d / ≤180d / longer) to stay at roughly ≤30 points. Every bucket is a mean of *daily* averages (`dailyAverages`, also used for the avg-pain tile). Empty buckets are `null`, `x` is the bucket index across the full range, and the chart uses `connectMissingData`. Smoothness comes from `curveType="monotoneX"` (no overshoot past 0/10) and from `animate` on `Line`/`Area`; victory-native's `useAnimatedPath` normalises paths with different point counts, so ranges morph into each other, but only while the `CartesianChart` stays mounted. The card keeps a fixed height and shows its empty state *inside* the card instead of returning `null`. Dots live in `FadingDots` keyed by `range`, which fades them in after the morph. X labels are plain RN `Text`, positioned from `onScaleChange`'s `xScale`, because victory's built-in x labels can't fade.
  - **Press-and-drag scrubber, on every range** (`useChartPressState` + `chartPressState`): a vertical guide line plus a focus dot (`ScrubIndicator`, driven directly by the press-state shared values) snap to the nearest bucket. It activates after `gestureLongPressDelay` (150ms) so a plain vertical swipe still scrolls the History `ScrollView`. The readout is in the **card header** (large value top-right with `/10`, plus `avg` for week/month buckets; the date replaces the subtitle) rather than near the touch point, because the thumb covers everything at or below where it presses. Bottom x labels dim to 30% instead of hiding. A `useAnimatedReaction` on `matchedIndex` crosses to JS via `scheduleOnRN` only when the bucket changes, so you get one state update and one `Haptics.selectionAsync()` tick per bucket, not one per frame. Empty buckets show `—` / "No check-in" and no dot. Readout dates come from `formatBucketDate()` in `painTrend.ts`.
  - **Metric switcher** (Pain / Stiffness / Mobility chips inside the card, local non-persisted `useState`, always opens on Pain): one chart for all three 0–10 body metrics instead of a chart per field. That was a deliberate product call: users enter a lot of data, but separate charts per field would just be a wall nobody reads. `buildTrend(..., metric)` / `dailyAverages(..., metric)` **skip `null` values** (`stiffness_level`/`range_of_motion` are nullable), and bucket boundaries depend only on range and check-in dates, never on the metric. So switching metric keeps an identical x axis and the line morphs as a pure y change. Chart points use a metric-agnostic `value` key (not `pain`). Titles, subtitles and chip labels come from `METRIC_CONFIG`. **Range of motion is "higher is better"**, the opposite of pain/stiffness, and its subtitle says so explicitly. Keep that in mind if anything ever colors values as good or bad.
  - **History stat tiles** (Avg pain · Flare-ups · Pain-free days, three in a row; labels have no range suffix since the range selector sits right above). The avg-pain trend arrow comes from `comparePeriods()` in `painTrend.ts`: the current Week/Month against the same-length window immediately before it, both as means of daily averages, shown in **points** ("▼ 0.8 vs prev. week"), not percent. It used to split raw check-ins in half by count and show a %, so going from 1 to 2 read as "+100%". It's computed from `allCheckins` because the previous window is outside the current range. It's hidden for All, when either window has fewer than 3 logged days, and for a change under 0.05. Pain-free days = `countPainFreeDays()`: days whose *daily average* is 0, shown as `painFree/logged`.
  - victory-native gestures need a `GestureHandlerRootView`. Root `_layout.tsx` wraps everything in one (with `style={{ flex: 1 }}`, since it isn't a NativeWind-interop'd component), because expo-router doesn't add it. Don't remove it, or the scrubber silently stops responding.

## Render-time clock and locale in History
- `SelectedDayPanel` reads the hour from `useTodayStore`'s `clock` (`new Date(clock).getHours()`), not a bare `new Date()`, so the evening card flips to "Log now" at the unlock hour without a remount.
- `useFlareUps` derives its `since` from `useToday()`, like `useCheckinHistory`, so the window moves at midnight.
- Date-fns locale in render comes from `DATE_FNS_LOCALES[locale]` (reactive `locale` from `useTranslation()`), never `currentDateFnsLocale()`.
