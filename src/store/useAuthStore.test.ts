import { supabase } from '@/lib/supabase';

import { useAuthStore } from './useAuthStore';

// useAuthStore now pulls in the i18n `t()` helper (via functionsError), which reads useLocaleStore, which persists via
// AsyncStorage — mock it the same way jest-expo docs recommend, since the
// native module isn't available in the test environment.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
      verifyOtp: jest.fn(),
      resend: jest.fn(),
      resetPasswordForEmail: jest.fn(),
    },
    functions: {
      invoke: jest.fn(),
    },
  },
}));

describe('useAuthStore', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('signIn returns error: null on success', async () => {
    (supabase.auth.signInWithPassword as jest.Mock).mockResolvedValue({ error: null });

    const result = await useAuthStore.getState().signIn('user@example.com', 'secret1');

    expect(result).toEqual({ error: null });
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'secret1',
    });
  });

  it('signIn returns the Supabase error message instead of throwing', async () => {
    (supabase.auth.signInWithPassword as jest.Mock).mockResolvedValue({
      error: { message: 'Invalid login credentials' },
    });

    const result = await useAuthStore.getState().signIn('user@example.com', 'wrong-password');

    expect(result).toEqual({ error: 'Invalid login credentials' });
  });

  it('signUp forwards the name into options.data', async () => {
    (supabase.auth.signUp as jest.Mock).mockResolvedValue({ error: null });

    await useAuthStore.getState().signUp('jane@example.com', 'secret1', 'Jane Doe');

    expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: 'jane@example.com',
      password: 'secret1',
      options: { data: { name: 'Jane Doe', locale: expect.stringMatching(/^(en|lt)$/) } },
    });
  });

  it('deleteAccount calls the edge function, then clears the local session', async () => {
    (supabase.functions.invoke as jest.Mock).mockResolvedValue({ data: { deleted: true }, error: null });
    (supabase.auth.signOut as jest.Mock).mockResolvedValue({ error: null });

    const result = await useAuthStore.getState().deleteAccount();

    expect(result).toEqual({ error: null });
    expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-account');
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('deleteAccount returns the function error and keeps the session', async () => {
    (supabase.functions.invoke as jest.Mock).mockResolvedValue({
      data: null,
      error: { message: 'Edge Function returned a non-2xx status code' },
    });

    const result = await useAuthStore.getState().deleteAccount();

    expect(result).toEqual({ error: 'Edge Function returned a non-2xx status code' });
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it('signIn on an unconfirmed email resends the code and asks for confirmation', async () => {
    (supabase.auth.signInWithPassword as jest.Mock).mockResolvedValue({
      error: { message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 },
    });
    (supabase.auth.resend as jest.Mock).mockResolvedValue({ error: null });

    const result = await useAuthStore.getState().signIn('jane@example.com', 'secret12');

    expect(result).toEqual({ error: null, needsConfirmation: true });
    expect(supabase.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'jane@example.com' });
  });

  it('signIn still asks for confirmation when the resend is rate-limited', async () => {
    (supabase.auth.signInWithPassword as jest.Mock).mockResolvedValue({
      error: { message: 'Email not confirmed', code: 'email_not_confirmed' },
    });
    (supabase.auth.resend as jest.Mock).mockResolvedValue({
      error: { message: 'rate limited', code: 'over_email_send_rate_limit' },
    });

    const result = await useAuthStore.getState().signIn('jane@example.com', 'secret12');

    expect(result).toEqual({ error: null, needsConfirmation: true });
  });

  it('signIn translates known error codes', async () => {
    (supabase.auth.signInWithPassword as jest.Mock).mockResolvedValue({
      error: { message: 'Invalid login credentials', code: 'invalid_credentials' },
    });

    const result = await useAuthStore.getState().signIn('jane@example.com', 'nope');

    expect(result).toEqual({ error: 'Wrong email or password.' });
  });

  it('signIn never throws, even if supabase-js does', async () => {
    (supabase.auth.signInWithPassword as jest.Mock).mockRejectedValue(new Error('boom'));

    const result = await useAuthStore.getState().signIn('jane@example.com', 'secret12');

    expect(result).toEqual({ error: 'No connection. Check your internet and try again.' });
  });

  it('verifyCode verifies a sign-up code by email', async () => {
    (supabase.auth.verifyOtp as jest.Mock).mockResolvedValue({ data: {}, error: null });

    const result = await useAuthStore.getState().verifyCode('jane@example.com', '123456', 'signup');

    expect(result).toEqual({ error: null });
    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({ email: 'jane@example.com', token: '123456', type: 'signup' });
  });

  it('verifyCode passes the recovery type through', async () => {
    (supabase.auth.verifyOtp as jest.Mock).mockResolvedValue({ data: {}, error: null });

    await useAuthStore.getState().verifyCode('jane@example.com', '123456', 'recovery');

    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({ email: 'jane@example.com', token: '123456', type: 'recovery' });
  });

  it('verifyCode explains a wrong or expired code', async () => {
    (supabase.auth.verifyOtp as jest.Mock).mockResolvedValue({
      data: {},
      error: { message: 'Token has expired or is invalid', code: 'otp_expired', status: 403 },
    });

    const result = await useAuthStore.getState().verifyCode('jane@example.com', '000000', 'signup');

    expect(result).toEqual({ error: 'That code is wrong or has expired. Check it, or send a new one.' });
  });

  it('resendCode uses resend for a sign-up code', async () => {
    (supabase.auth.resend as jest.Mock).mockResolvedValue({ error: null });

    const result = await useAuthStore.getState().resendCode('jane@example.com', 'signup');

    expect(result).toEqual({ error: null });
    expect(supabase.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'jane@example.com' });
    expect(supabase.auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('resendCode asks for a new reset for a recovery code', async () => {
    (supabase.auth.resetPasswordForEmail as jest.Mock).mockResolvedValue({ error: null });

    await useAuthStore.getState().resendCode('jane@example.com', 'recovery');

    expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('jane@example.com');
    expect(supabase.auth.resend).not.toHaveBeenCalled();
  });

  it('resendCode reports the rate limit', async () => {
    (supabase.auth.resend as jest.Mock).mockResolvedValue({
      error: { message: 'For security purposes…', code: 'over_email_send_rate_limit', status: 429 },
    });

    const result = await useAuthStore.getState().resendCode('jane@example.com', 'signup');

    expect(result).toEqual({ error: 'Too many emails sent to this address. Wait a minute and try again.' });
  });
});
