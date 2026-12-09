import { requestAppleSignIn } from '@/lib/appleAuth';
import { supabase } from '@/lib/supabase';

import { useAuthStore } from './useAuthStore';

// useAuthStore now pulls in the i18n `t()` helper (via functionsError), which reads useLocaleStore, which persists via
// AsyncStorage — mock it the same way jest-expo docs recommend, since the
// native module isn't available in the test environment.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@/lib/appleAuth', () => ({
  requestAppleSignIn: jest.fn(),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
      verifyOtp: jest.fn(),
      resend: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      updateUser: jest.fn(),
      signInWithIdToken: jest.fn(),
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

  it('signUp leaves the name out when it is blank', async () => {
    (supabase.auth.signUp as jest.Mock).mockResolvedValue({ error: null });

    await useAuthStore.getState().signUp('jane@example.com', 'secret12', '  ');

    expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: 'jane@example.com',
      password: 'secret12',
      options: { data: { locale: expect.stringMatching(/^(en|lt)$/) } },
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

  it('requestPasswordReset asks Supabase to email a code', async () => {
    (supabase.auth.resetPasswordForEmail as jest.Mock).mockResolvedValue({ data: {}, error: null });

    const result = await useAuthStore.getState().requestPasswordReset('jane@example.com');

    expect(result).toEqual({ error: null });
    expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('jane@example.com');
  });

  it('requestPasswordReset reports the email rate limit', async () => {
    (supabase.auth.resetPasswordForEmail as jest.Mock).mockResolvedValue({
      data: null,
      error: { message: 'rate limit', code: 'over_email_send_rate_limit', status: 429 },
    });

    const result = await useAuthStore.getState().requestPasswordReset('jane@example.com');

    expect(result).toEqual({ error: 'Too many emails sent to this address. Wait a minute and try again.' });
  });

  it('requestPasswordReset never throws', async () => {
    (supabase.auth.resetPasswordForEmail as jest.Mock).mockRejectedValue(new Error('offline'));

    const result = await useAuthStore.getState().requestPasswordReset('jane@example.com');

    expect(result).toEqual({ error: 'No connection. Check your internet and try again.' });
  });

  it('setNewPassword updates only the password', async () => {
    (supabase.auth.updateUser as jest.Mock).mockResolvedValue({ data: {}, error: null });

    const result = await useAuthStore.getState().setNewPassword('new-secret-1');

    expect(result).toEqual({ error: null });
    expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: 'new-secret-1' });
  });

  it('setNewPassword explains that the new password must differ from the old one', async () => {
    (supabase.auth.updateUser as jest.Mock).mockResolvedValue({
      data: null,
      error: { message: 'New password should be different', code: 'same_password', status: 422 },
    });

    const result = await useAuthStore.getState().setNewPassword('same-as-before');

    expect(result).toEqual({ error: 'The new password must be different from the old one.' });
  });

  it('setNewPassword never throws', async () => {
    (supabase.auth.updateUser as jest.Mock).mockRejectedValue(new Error('offline'));

    const result = await useAuthStore.getState().setNewPassword('new-secret-1');

    expect(result).toEqual({ error: 'No connection. Check your internet and try again.' });
  });

  describe('deleteAccount', () => {
    beforeEach(() => {
      (supabase.auth.signOut as jest.Mock).mockResolvedValue({ error: null });
    });

    it('never asks Apple again: Apple accounts use the token stored at sign-in', async () => {
      (supabase.functions.invoke as jest.Mock).mockResolvedValue({ data: { deleted: true }, error: null });

      await useAuthStore.getState().deleteAccount();

      expect(requestAppleSignIn).not.toHaveBeenCalled();
      expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-account');
    });

    it('asks the user to sign in with Apple again when no token was stored, and keeps the session', async () => {
      (supabase.functions.invoke as jest.Mock).mockResolvedValue({
        data: null,
        error: {
          message: 'Edge Function returned a non-2xx status code',
          context: { json: async () => ({ error: 'x', error_code: 'apple_token_missing' }) },
        },
      });

      const result = await useAuthStore.getState().deleteAccount();

      expect(result.error).toMatch(/sign in with Apple once more/);
      expect(supabase.auth.signOut).not.toHaveBeenCalled();
    });

    it('explains when Apple could not be reached, and deletes nothing', async () => {
      (supabase.functions.invoke as jest.Mock).mockResolvedValue({
        data: null,
        error: {
          message: 'Edge Function returned a non-2xx status code',
          context: { json: async () => ({ error: 'x', error_code: 'apple_revoke_failed' }) },
        },
      });

      const result = await useAuthStore.getState().deleteAccount();

      expect(result.error).toMatch(/Nothing was deleted/);
      expect(supabase.auth.signOut).not.toHaveBeenCalled();
    });

    it('never throws', async () => {
      (supabase.functions.invoke as jest.Mock).mockRejectedValue(new Error('offline'));

      expect(await useAuthStore.getState().deleteAccount()).toEqual({
        error: 'No connection. Check your internet and try again.',
      });
    });
  });

  describe('signInWithApple', () => {
    const ok = {
      status: 'ok',
      identityToken: 'id-token',
      rawNonce: 'raw-nonce',
      fullName: 'Jane Doe',
      authorizationCode: 'apple-code',
    };

    beforeEach(() => {
      (supabase.functions.invoke as jest.Mock).mockResolvedValue({ data: { linked: true }, error: null });
    });

    it('passes the identity token and the RAW nonce to Supabase', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue(ok);
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({
        data: { user: { user_metadata: {} } },
        error: null,
      });
      (supabase.auth.updateUser as jest.Mock).mockResolvedValue({ error: null });

      const result = await useAuthStore.getState().signInWithApple();

      expect(result).toEqual({ error: null });
      expect(supabase.auth.signInWithIdToken).toHaveBeenCalledWith({
        provider: 'apple',
        token: 'id-token',
        nonce: 'raw-nonce',
      });
    });

    it('saves the name Apple sends on the first sign-in', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue(ok);
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({
        data: { user: { user_metadata: {} } },
        error: null,
      });
      (supabase.auth.updateUser as jest.Mock).mockResolvedValue({ error: null });

      await useAuthStore.getState().signInWithApple();

      expect(supabase.auth.updateUser).toHaveBeenCalledWith({ data: { name: 'Jane Doe' } });
    });

    it('never overwrites a name the account already has', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue(ok);
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({
        data: { user: { user_metadata: { name: 'Existing Name' } } },
        error: null,
      });

      await useAuthStore.getState().signInWithApple();

      expect(supabase.auth.updateUser).not.toHaveBeenCalled();
    });

    it('does not touch the profile when Apple sent no name (later sign-ins)', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue({ ...ok, fullName: null });
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({
        data: { user: { user_metadata: {} } },
        error: null,
      });

      await useAuthStore.getState().signInWithApple();

      expect(supabase.auth.updateUser).not.toHaveBeenCalled();
    });

    it('still signs in when saving the name fails', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue(ok);
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({
        data: { user: { user_metadata: {} } },
        error: null,
      });
      (supabase.auth.updateUser as jest.Mock).mockResolvedValue({ error: { message: 'nope' } });

      expect(await useAuthStore.getState().signInWithApple()).toEqual({ error: null });
    });

    it("sends Apple's one-time code to apple-link right after signing in", async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue(ok);
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({
        data: { user: { user_metadata: { name: 'Jane' } } },
        error: null,
      });

      await useAuthStore.getState().signInWithApple();

      expect(supabase.functions.invoke).toHaveBeenCalledWith('apple-link', {
        body: { authorizationCode: 'apple-code' },
      });
    });

    it('still signs in when linking fails or throws (reported later, at deletion)', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue({ ...ok, fullName: null });
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({
        data: { user: { user_metadata: {} } },
        error: null,
      });

      (supabase.functions.invoke as jest.Mock).mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
      expect(await useAuthStore.getState().signInWithApple()).toEqual({ error: null });

      (supabase.functions.invoke as jest.Mock).mockRejectedValueOnce(new Error('offline'));
      expect(await useAuthStore.getState().signInWithApple()).toEqual({ error: null });
    });

    it('does not call apple-link when Apple sent no code, or when sign-in failed', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue({ ...ok, authorizationCode: null });
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({ data: { user: { user_metadata: {} } }, error: null });
      await useAuthStore.getState().signInWithApple();

      (requestAppleSignIn as jest.Mock).mockResolvedValue(ok);
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({ data: { user: null }, error: { message: 'no' } });
      await useAuthStore.getState().signInWithApple();

      expect(supabase.functions.invoke).not.toHaveBeenCalled();
    });

    it('treats a cancelled Apple sheet as no error and no Supabase call', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue({ status: 'cancelled' });

      const result = await useAuthStore.getState().signInWithApple();

      expect(result).toEqual({ error: null, cancelled: true });
      expect(supabase.auth.signInWithIdToken).not.toHaveBeenCalled();
    });

    it('returns a message when Apple sign-in is unavailable', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue({ status: 'unavailable' });

      const result = await useAuthStore.getState().signInWithApple();

      expect(result.error).toBe("Sign in with Apple isn't available right now. Please try again.");
    });

    it('returns the Supabase error and never throws', async () => {
      (requestAppleSignIn as jest.Mock).mockResolvedValue(ok);
      (supabase.auth.signInWithIdToken as jest.Mock).mockResolvedValue({
        data: { user: null },
        error: { message: 'Provider not enabled' },
      });
      expect(await useAuthStore.getState().signInWithApple()).toEqual({ error: 'Provider not enabled' });

      (supabase.auth.signInWithIdToken as jest.Mock).mockRejectedValue(new Error('offline'));
      expect(await useAuthStore.getState().signInWithApple()).toEqual({
        error: 'No connection. Check your internet and try again.',
      });
    });
  });
});
