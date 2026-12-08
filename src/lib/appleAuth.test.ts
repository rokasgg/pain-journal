import { createAppleAuth } from './appleAuth';

const mockApple = {
  isAvailableAsync: jest.fn(),
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  AppleAuthenticationButton: 'AppleButton',
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationButtonStyle: { BLACK: 2, WHITE: 0 },
};

const mockCrypto = {
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomBytes: jest.fn((n: number) => new Uint8Array(n).fill(171)),
  digestStringAsync: jest.fn(async (_algorithm: string, data: string) => `sha256(${data})`),
};

// Fake native modules, injected: Jest can't run the real dynamic import().
const { isAppleSignInAvailable, requestAppleSignIn } = createAppleAuth({
  loadApple: async () => mockApple as never,
  loadCrypto: async () => mockCrypto as never,
});

describe('appleAuth', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());
  afterEach(() => jest.clearAllMocks());

  it('shows the button kit only when Apple sign-in is available', async () => {
    mockApple.isAvailableAsync.mockResolvedValue(true);
    expect(await isAppleSignInAvailable()).toBe(true);

    mockApple.isAvailableAsync.mockResolvedValue(false);
    expect(await isAppleSignInAvailable()).toBe(false);

    mockApple.isAvailableAsync.mockRejectedValue(new Error('boom'));
    expect(await isAppleSignInAvailable()).toBe(false);
  });

  it('sends Apple the SHA-256 hash of the nonce and keeps the raw nonce for Supabase', async () => {
    mockApple.signInAsync.mockResolvedValue({
      identityToken: 'jwt',
      authorizationCode: 'code',
      fullName: { givenName: 'Jane', familyName: 'Doe' },
    });

    const result = await requestAppleSignIn();

    const sent = mockApple.signInAsync.mock.calls[0][0];
    expect(result).toMatchObject({
      status: 'ok',
      identityToken: 'jwt',
      fullName: 'Jane Doe',
      authorizationCode: 'code',
    });
    if (result.status !== 'ok') throw new Error('expected ok');
    expect(result.rawNonce).toBe('ab'.repeat(32));
    expect(sent.nonce).toBe(`sha256(${result.rawNonce})`);
    expect(sent.nonce).not.toBe(result.rawNonce);
    expect(sent.requestedScopes).toEqual([0, 1]);
  });

  it('returns no name on later sign-ins', async () => {
    mockApple.signInAsync.mockResolvedValue({ identityToken: 'jwt', fullName: null });
    const result = await requestAppleSignIn();
    expect(result).toMatchObject({ status: 'ok', fullName: null, authorizationCode: null });
  });

  it('treats closing the Apple sheet as cancelled, not an error', async () => {
    mockApple.signInAsync.mockRejectedValue({ code: 'ERR_REQUEST_CANCELED' });
    expect(await requestAppleSignIn()).toEqual({ status: 'cancelled' });
  });

  it('never throws on other failures', async () => {
    mockApple.signInAsync.mockRejectedValue(new Error('ERR_REQUEST_FAILED'));
    expect(await requestAppleSignIn()).toEqual({ status: 'unavailable' });
  });

  it('is unavailable without an identity token', async () => {
    mockApple.signInAsync.mockResolvedValue({ identityToken: null, fullName: null });
    expect(await requestAppleSignIn()).toEqual({ status: 'unavailable' });
  });
});
