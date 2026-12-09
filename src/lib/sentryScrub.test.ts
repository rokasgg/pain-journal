import type * as Sentry from '@sentry/react-native';

import { scrubEvent } from '@/lib/sentryScrub';

describe('scrubEvent', () => {
  it('removes text the user could have typed but keeps the stack and device info', () => {
    const event = {
      message: 'Invalid value "my back hurts"',
      logentry: { message: 'x' },
      extra: { input: 'my back hurts' },
      user: { id: 'u1', email: 'a@b.c', ip_address: '1.2.3.4' },
      exception: { values: [{ type: 'ZodError', value: 'Expected number, got "my back hurts"', stacktrace: { frames: [] } }] },
      contexts: { device: { model: 'iPhone' }, custom: { note: 'private' } },
      breadcrumbs: [
        { category: 'console', message: 'hi' },
        { category: 'navigation', message: 'to /x', data: { q: 'secret' } },
      ],
      request: { url: 'https://x', data: 'body', headers: { a: 'b' } },
    } as unknown as Sentry.ErrorEvent;

    const out = scrubEvent(event);

    expect(out.message).toBeUndefined();
    expect(out.logentry).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.user).toEqual({ id: 'u1' });
    expect(out.exception?.values?.[0].value).toBeUndefined();
    expect(out.exception?.values?.[0].type).toBe('ZodError');
    expect(out.exception?.values?.[0].stacktrace).toBeDefined();
    expect(out.contexts).toEqual({ device: { model: 'iPhone' } });
    expect(out.breadcrumbs).toEqual([{ category: 'navigation', message: undefined, data: undefined }]);
    expect(out.request?.data).toBeUndefined();
    expect(out.request?.headers).toBeUndefined();
  });
});
