# Haptics and sounds

Read this when working on vibration or sounds. The global rules are in CLAUDE.md.

## Haptics (`src/utils/haptics.ts`)
- **The only file allowed to import `expo-haptics`.** Everything else calls the semantic helper, so the same meaning always feels the same. The vocabulary:
  - `tick()` (selection): a value or option changed. Slider steps, chips, Yes/No, segmented controls, switches, tab switches, chart scrub, Wrap slides.
  - `tap()` (light impact): wizard page turns.
  - `press()` (medium impact): long-press opening an `ActionSheet`.
  - `success()`: an action actually finished.
  - `warning()`: a destructive `ConfirmModal` opens.
  - `error()`: an error toast.
  - `checkin()`: three soft impacts, 140ms apart, as the sun or moon lands. **Reserved for new check-ins.**
  - `waterDrop()` (light impact) per landing drop in the training watering, and `grow()` (medium impact) on the flash when the oak grows a stage at a check-in milestone.
- **Vibrate on** a choice made, a value stepping, a completion or a warning. **Never** on scrolling, typing, plain navigation links, or every button press. Final Save buttons don't vibrate on tap; the success haptic fires only once the save resolves (via the success toast), so a failed save never feels successful.
- **Wizards use `useStepHaptic(step)`** (`src/hooks/useStepHaptic.ts`), one call per wizard, rather than a call per Next/Back button. It fires `tap()` whenever the step key changes (skipping first mount), so Next, Back, jump-to-step and summary "Edit" are all covered. `CheckinForm` keys it on `` `${step}-${flareUpStepDone}-${routineStepDone}` `` so its pre-steps count as pages. Add the hook to any new wizard.
- **Chosen spots:**
  - `ScaleSliderCard` ticks only when the tile changes (last committed value in a ref).
  - Segmented controls (History section/range, chart metric, Theme/Language switchers) tick only when switching to a *different* option.
  - Tabs tick via `screenListeners` in `(tabs)/_layout.tsx`, only when `!navigation.isFocused()`.
- **Check-in completion is a sequence, not a double buzz** (all fired from `WateringCelebrationHost`):
  - `success()` as the screen opens.
  - `checkin()` plus the chime at the sky moment's peak (`CELEBRATION_PEAK_MS`, 1100ms, in `useCelebrationStore.ts`): the sun reaches the top or the moon settles, and the oak reacts.
  - On milestones only, a second `success()` as the oak grows, plus `grow()` on the flash.
  - One `tick()` as the day number ticks up.

  Edits get none of this, because the celebration only fires for *new* check-ins.
- **User setting:** "Vibration" `Switch` in Settings, backed by the persisted `useHapticsStore` (`enabled`, default `true`). Some chronic-pain users find vibration unpleasant. The helper reads it non-reactively (`getState()`, like `t()` reads the locale), so it works from Zustand actions and utils. Every call is fire-and-forget and swallows native errors.
- Haptics don't work in the iOS simulator. Verify on a real device.

## Sounds (`src/utils/sounds.ts`, `useSoundStore`)
- **The only file allowed to import `expo-audio`.** It loads it via a guarded dynamic `import()` (like `healthkit.ts`), so builds made before the native module was added stay silent instead of crashing. Calls are fire-and-forget and swallow errors.
- **Vocabulary:**
  - `celebrate()`: a new check-in.
  - `milestone()`: the rarer three-note chime.
  - `prepare()`: preloads the module; `useCheckinCelebration().capture()` calls it, so the first chime isn't late.

  **Don't add sounds to taps or navigation.**
- **The audio files are `assets/sounds/checkin-chime.wav` and `milestone-chime.wav`.** They were synthesized (sine partials with a fast decay, so there's no licence to worry about), and `src/types/audio.d.ts` types `*.wav` imports.
- **The session uses `playsInSilentMode: false` and `interruptionMode: 'mixWithOthers'`.** So the iPhone silent switch mutes it, and it never pauses the user's music.
- **User setting:** a "Sounds" `Switch` in Settings → Preferences, next to Vibration. It's the persisted `useSoundStore.enabled` (default `true`), read via `getState()`. Turning it on plays the chime once.
- **`app.json` configures the `expo-audio` plugin with `microphonePermission: false`, `recordAudioAndroid: false` and `enableBackgroundPlayback: false`.** Its defaults add a microphone permission and the `audio` background mode, which App Review rejects for an app that doesn't use them. `expo-image-picker` also gets `microphonePermission: false`, since it adds a microphone permission for video otherwise.
- It's a native module, so it needs a rebuild. Sounds need a real device for the silent-switch check.
