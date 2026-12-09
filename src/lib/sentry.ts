import * as Sentry from '@sentry/react-native';

import { scrubEvent } from '@/lib/sentryScrub';

// Crash and error reporting. Missing DSN = disabled (the app must always boot
// without a .env file, same as supabase.ts and purchases.ts).
//
// This app holds health data, so nothing the user typed may leave the phone:
// no PII, no replay or screenshots, no console/breadcrumb text, no request
// bodies. Events carry only the stack, device/OS info and the Supabase user
// id (set in the root layout, never the email).
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

export const sentryEnabled = !!dsn && !__DEV__;

export function initSentry(): void {
  if (!sentryEnabled) return;
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    enableLogs: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    tracesSampleRate: 0,
    beforeBreadcrumb: (breadcrumb) => (breadcrumb.category === 'console' ? null : breadcrumb),
    beforeSend: scrubEvent,
  });
}

export function captureError(error: unknown): void {
  if (!sentryEnabled) return;
  Sentry.captureException(error);
}

export function setSentryUser(userId: string | null): void {
  if (!sentryEnabled) return;
  Sentry.setUser(userId ? { id: userId } : null);
}

export const wrapWithSentry = Sentry.wrap;
