import {
  buildAppleDisplayName,
  bytesToHex,
  getAuthProviders,
  hasAppleLogin,
  hasPasswordLogin,
  isAppleCancelError,
  isPrivateRelayEmail,
} from './authProviders';

const user = (providers: string[], identityProviders: string[] = providers) => ({
  app_metadata: { provider: providers[0], providers },
  identities: identityProviders.map((provider) => ({ provider })) as never,
});

describe('getAuthProviders', () => {
  it('merges metadata and identities without duplicates', () => {
    expect(getAuthProviders(user(['email', 'apple']))).toEqual(['email', 'apple']);
  });

  it('reads identities when metadata has no list', () => {
    expect(getAuthProviders({ app_metadata: {}, identities: [{ provider: 'apple' }] as never })).toEqual(['apple']);
  });

  it('is empty for no user', () => {
    expect(getAuthProviders(null)).toEqual([]);
  });
});

describe('hasAppleLogin / hasPasswordLogin', () => {
  it('Apple-only: Apple yes, password no', () => {
    expect(hasAppleLogin(user(['apple']))).toBe(true);
    expect(hasPasswordLogin(user(['apple']))).toBe(false);
  });

  it('email-only: password yes, Apple no', () => {
    expect(hasAppleLogin(user(['email']))).toBe(false);
    expect(hasPasswordLogin(user(['email']))).toBe(true);
  });

  it('linked accounts have both', () => {
    expect(hasAppleLogin(user(['email', 'apple']))).toBe(true);
    expect(hasPasswordLogin(user(['email', 'apple']))).toBe(true);
  });

  it('treats a user without provider info (dev skip-login) as a password account', () => {
    expect(hasPasswordLogin({ app_metadata: {}, identities: undefined })).toBe(true);
  });
});

describe('isPrivateRelayEmail', () => {
  it('detects Apple relay addresses, any case', () => {
    expect(isPrivateRelayEmail('abc123@privaterelay.appleid.com')).toBe(true);
    expect(isPrivateRelayEmail('ABC@PrivateRelay.AppleID.com')).toBe(true);
  });

  it('is false for real addresses and empty values', () => {
    expect(isPrivateRelayEmail('jane@example.com')).toBe(false);
    expect(isPrivateRelayEmail('x@evil.com?privaterelay.appleid.com')).toBe(false);
    expect(isPrivateRelayEmail(null)).toBe(false);
    expect(isPrivateRelayEmail('')).toBe(false);
  });
});

describe('buildAppleDisplayName', () => {
  it('joins given and family name', () => {
    expect(buildAppleDisplayName({ givenName: 'Jane', familyName: 'Doe' })).toBe('Jane Doe');
  });

  it('copes with a missing part and stray spaces', () => {
    expect(buildAppleDisplayName({ givenName: ' Jane ', familyName: null })).toBe('Jane');
    expect(buildAppleDisplayName({ givenName: null, familyName: 'Doe' })).toBe('Doe');
  });

  it('returns null when Apple sent no name (every sign-in after the first)', () => {
    expect(buildAppleDisplayName(null)).toBeNull();
    expect(buildAppleDisplayName({ givenName: null, familyName: null })).toBeNull();
    expect(buildAppleDisplayName({ givenName: '  ', familyName: '' })).toBeNull();
  });
});

describe('isAppleCancelError', () => {
  it('recognises the cancel code only', () => {
    expect(isAppleCancelError({ code: 'ERR_REQUEST_CANCELED' })).toBe(true);
    expect(isAppleCancelError({ code: 'ERR_REQUEST_FAILED' })).toBe(false);
    expect(isAppleCancelError(new Error('x'))).toBe(false);
    expect(isAppleCancelError(null)).toBe(false);
  });
});

describe('bytesToHex', () => {
  it('encodes with leading zeros', () => {
    expect(bytesToHex(new Uint8Array([0, 15, 255, 16]))).toBe('000fff10');
  });
});
