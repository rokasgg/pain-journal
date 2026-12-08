import { authErrorKey, authErrorMessage } from './authErrors';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('authErrorKey', () => {
  it.each([
    ['invalid_credentials', 'auth.errors.invalidCredentials'],
    ['otp_expired', 'auth.errors.codeInvalid'],
    ['over_email_send_rate_limit', 'auth.errors.tooManyEmails'],
    ['weak_password', 'auth.errors.weakPassword'],
    ['same_password', 'auth.errors.samePassword'],
  ])('maps %s', (code, key) => {
    expect(authErrorKey({ code, message: 'x' })).toBe(key);
  });

  it('treats a failed fetch as a network error', () => {
    expect(authErrorKey({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toBe('auth.errors.network');
  });

  it('returns null for unknown codes', () => {
    expect(authErrorKey({ code: 'something_new', message: 'x' })).toBeNull();
  });
});

describe('authErrorMessage', () => {
  it('translates known codes', () => {
    expect(authErrorMessage({ code: 'otp_expired', message: 'Token has expired or is invalid' })).toBe(
      'That code is wrong or has expired. Check it, or send a new one.',
    );
  });

  it("falls back to Supabase's message, then to a generic one", () => {
    expect(authErrorMessage({ message: 'Unexpected thing' })).toBe('Unexpected thing');
    expect(authErrorMessage({})).toBe('Something went wrong. Please try again.');
  });
});
