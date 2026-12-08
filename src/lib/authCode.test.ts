import { cooldownRemaining, isOtpPurpose, RESEND_COOLDOWN_SECONDS, sanitizeCode } from './authCode';

describe('sanitizeCode', () => {
  it('keeps digits only', () => {
    expect(sanitizeCode('123 456')).toBe('123456');
    expect(sanitizeCode('12-a3')).toBe('123');
  });

  it('cuts to 6 digits', () => {
    expect(sanitizeCode('12345678')).toBe('123456');
  });
});

describe('cooldownRemaining', () => {
  const sent = 1_000_000;

  it('is the full cooldown right after sending', () => {
    expect(cooldownRemaining(sent, sent)).toBe(RESEND_COOLDOWN_SECONDS);
  });

  it('counts down in whole seconds', () => {
    expect(cooldownRemaining(sent, sent + 1_500)).toBe(59);
    expect(cooldownRemaining(sent, sent + 59_999)).toBe(1);
  });

  it('is 0 once the cooldown has passed, or nothing was sent', () => {
    expect(cooldownRemaining(sent, sent + 60_000)).toBe(0);
    expect(cooldownRemaining(sent, sent + 600_000)).toBe(0);
    expect(cooldownRemaining(null, sent)).toBe(0);
  });

  it('never exceeds the cooldown if the clock moves backwards', () => {
    expect(cooldownRemaining(sent, sent - 10_000)).toBe(RESEND_COOLDOWN_SECONDS);
  });
});

describe('isOtpPurpose', () => {
  it('accepts only signup and recovery', () => {
    expect(isOtpPurpose('signup')).toBe(true);
    expect(isOtpPurpose('recovery')).toBe(true);
    expect(isOtpPurpose('email')).toBe(false);
    expect(isOtpPurpose(undefined)).toBe(false);
  });
});
