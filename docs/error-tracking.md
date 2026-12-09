# Error tracking (Sentry)

Read this when working on Sentry. The global rules are in CLAUDE.md.

## Error tracking (`src/lib/sentry.ts`, Sentry)
- **`@sentry/react-native`** (native module, needs a rebuild; its Expo config plugin is in `app.json`). `src/lib/sentry.ts` is the only importer apart from `metro.config.js` (`getSentryExpoConfig`, which emits debug ids for source maps). `initSentry()` runs at module scope in root `_layout.tsx`, and the default export is `wrapWithSentry(RootLayout)`. `ErrorBoundary.componentDidCatch` calls `captureError`.
- **Off unless `EXPO_PUBLIC_SENTRY_DSN` is set, and always off in `__DEV__`** (`sentryEnabled`), so the app boots without a `.env`. The DSN isn't secret. Add it to each `eas.json` profile's `env` (currently empty strings).
- **Health data: nothing the user typed may leave the phone.** `sendDefaultPii: false`, no screenshots, view hierarchy, tracing or logs, no replay, console breadcrumbs dropped, other breadcrumbs stripped of message/data (fetch URLs carry Supabase filters), request bodies/headers removed. The only user field is the Supabase user id (`setSentryUser`, root layout), never the email. Keep this when adding options. Sentry must be listed in the privacy policy and App Store privacy label (Diagnostics); pick the EU region when creating the project.
- **Source maps** upload during EAS builds: set `SENTRY_AUTH_TOKEN` as an EAS secret and `SENTRY_ORG` / `SENTRY_PROJECT` as env vars (or plugin options). Without them, release stack traces are minified.
- **Not wired yet:** the `{ error }` results from the Supabase hooks are only toasted, not reported. Use `captureError` where an unexpected failure (not a validation or network message) should be tracked.

## Scrubber (`src/lib/sentryScrub.ts`, tested)
- `beforeSend` also drops `message`, `logentry`, `extra`, the exception **messages** (type and stack stay; a Zod/PostgREST error can embed typed input) and every context except Sentry's own device/os/app/runtime ones. Native crashes skip this JS scrubber: check one on the dashboard.
