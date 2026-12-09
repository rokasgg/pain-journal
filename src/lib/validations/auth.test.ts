import {
  forgotPasswordSchema,
  loginSchema,
  newPasswordSchema,
  otpCodeSchema,
  PASSWORD_MIN_LENGTH,
  passwordCharsLeft,
  registerSchema,
} from './auth';

describe('loginSchema', () => {
  it('accepts a valid email and password', () => {
    const result = loginSchema.safeParse({ email: 'user@example.com', password: 'secret1' });
    expect(result.success).toBe(true);
  });

  it('rejects an invalid email', () => {
    const result = loginSchema.safeParse({ email: 'not-an-email', password: 'secret1' });
    expect(result.success).toBe(false);
  });

  it('rejects an empty password', () => {
    const result = loginSchema.safeParse({ email: 'user@example.com', password: '' });
    expect(result.success).toBe(false);
  });

  // Accounts created before the 8-character rule must still be able to log in.
  it('does not apply the new-password minimum length', () => {
    const result = loginSchema.safeParse({ email: 'user@example.com', password: 'abc' });
    expect(result.success).toBe(true);
  });

  it('trims spaces around the email', () => {
    const result = loginSchema.safeParse({ email: '  user@example.com ', password: 'x' });
    expect(result.success && result.data.email).toBe('user@example.com');
  });
});

describe('registerSchema', () => {
  const base = { name: 'Jane Doe', email: 'jane@example.com', password: 'secret12' };

  it('accepts a valid form', () => {
    expect(registerSchema.safeParse(base).success).toBe(true);
  });

  it(`requires at least ${PASSWORD_MIN_LENGTH} characters`, () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    const result = registerSchema.safeParse({ ...base, password: 'secret1' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]).toMatchObject({ path: ['password'], message: 'validation.passwordMinLength' });
    }
  });

  it('treats the name as optional', () => {
    expect(registerSchema.safeParse({ ...base, name: '' }).success).toBe(true);
    const spaces = registerSchema.safeParse({ ...base, name: '   ' });
    expect(spaces.success && spaces.data.name).toBe('');
  });
});

describe('passwordCharsLeft', () => {
  it('counts down to zero', () => {
    expect(passwordCharsLeft('')).toBe(8);
    expect(passwordCharsLeft('abc')).toBe(5);
    expect(passwordCharsLeft('abcdefgh')).toBe(0);
    expect(passwordCharsLeft('abcdefghijk')).toBe(0);
  });
});

describe('forgotPasswordSchema', () => {
  it('requires a valid email', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'a@b.co' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: '' }).success).toBe(false);
  });
});

describe('otpCodeSchema', () => {
  it('accepts exactly 6 digits', () => {
    expect(otpCodeSchema.safeParse({ code: '012345' }).success).toBe(true);
  });

  it.each(['', '12345', '1234567', '12a456', '123 45'])('rejects %p', (code) => {
    expect(otpCodeSchema.safeParse({ code }).success).toBe(false);
  });

  it('uses the required message for an empty code', () => {
    const result = otpCodeSchema.safeParse({ code: '' });
    expect(!result.success && result.error.issues[0].message).toBe('validation.codeRequired');
  });
});

describe('newPasswordSchema', () => {
  it('accepts matching passwords of the minimum length', () => {
    expect(newPasswordSchema.safeParse({ password: 'abcd1234', confirmPassword: 'abcd1234' }).success).toBe(true);
  });

  it('rejects a short password', () => {
    const result = newPasswordSchema.safeParse({ password: 'abc1234', confirmPassword: 'abc1234' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]).toMatchObject({ path: ['password'], message: 'validation.passwordMinLength' });
    }
  });

  it('attaches the mismatch to confirmPassword', () => {
    const result = newPasswordSchema.safeParse({ password: 'abcd1234', confirmPassword: 'abcd12345' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]).toMatchObject({ path: ['confirmPassword'], message: 'validation.passwordsDoNotMatch' });
    }
  });

  it('requires the repeat field', () => {
    expect(newPasswordSchema.safeParse({ password: 'abcd1234', confirmPassword: '' }).success).toBe(false);
  });
});
