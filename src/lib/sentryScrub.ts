import type * as Sentry from '@sentry/react-native';

// Contexts Sentry fills in itself (device, OS, app, runtime). Anything else
// can be set by code and might carry what the user typed.
const SAFE_CONTEXTS = ['device', 'os', 'app', 'runtime', 'culture', 'react_native_context', 'trace'];

// Strips everything a user could have typed from an error event, keeping the
// stack, device/OS info and the Supabase user id. Exception messages go too:
// a Zod or PostgREST error can embed the rejected input.
export function scrubEvent<T extends Sentry.ErrorEvent>(event: T): T {
  // Breadcrumbs can contain console output, navigation params and fetch URLs
  // (which include Supabase query filters with dates and ids).
  event.breadcrumbs = (event.breadcrumbs ?? [])
    .filter((b) => b.category !== 'console')
    .map((b) => ({ ...b, message: undefined, data: undefined }));
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;
    delete event.request.headers;
  }
  if (event.user) {
    event.user = { id: event.user.id };
  }
  delete event.message;
  delete event.logentry;
  delete event.extra;
  delete event.tags?.['user_input'];
  for (const exception of event.exception?.values ?? []) {
    // Keep the error type and stack; the message is the part that can hold text.
    exception.value = undefined;
  }
  if (event.contexts) {
    event.contexts = Object.fromEntries(
      Object.entries(event.contexts).filter(([key]) => SAFE_CONTEXTS.includes(key)),
    ) as typeof event.contexts;
  }
  return event;
}
