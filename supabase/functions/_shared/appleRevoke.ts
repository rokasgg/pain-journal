// Sign in with Apple: revoking a user's Apple tokens when their account is
// deleted (App Store guideline 5.1.1(v) requires it for apps that offer Sign
// in with Apple). Server-side only: the Apple private key (.p8) is a Supabase
// secret and must never ship in the app.
//
// Flow (https://developer.apple.com/documentation/signinwithapplerestapi):
//   1. The app asks Apple for a fresh one-time authorization code (valid 5 minutes, single use).
//   2. exchangeAuthorizationCode(): POST /auth/token with that code -> refresh_token + id_token.
//   3. The id_token's `sub` must equal the account's Apple identity (guards against
//      a different Apple ID being signed in on the phone).
//   4. revokeRefreshToken(): POST /auth/revoke.
// Every request is signed with a short-lived ES256 "client secret" JWT made from the .p8 key.

const APPLE_TOKEN_URL = "https://appleid.apple.com/auth/token";
const APPLE_REVOKE_URL = "https://appleid.apple.com/auth/revoke";
const APPLE_AUDIENCE = "https://appleid.apple.com";
const CLIENT_SECRET_TTL_SECONDS = 300;

export interface AppleConfig {
  teamId: string; // 10 characters, Apple Developer -> Membership
  keyId: string; // 10 characters, the Sign in with Apple key
  clientId: string; // the app's bundle ID for a native app
  privateKey: string; // contents of the .p8 file
}

export class AppleError extends Error {
  step: "token" | "revoke" | "key";
  status: number | null;
  constructor(step: "token" | "revoke" | "key", status: number | null = null) {
    // Never put tokens, codes or keys in the message: it gets logged.
    super(`Apple ${step} request failed${status === null ? "" : ` (${status})`}`);
    this.name = "AppleError";
    this.step = step;
    this.status = status;
  }
}

// null = not configured (any secret missing). Set the four with `supabase secrets set`.
export function readAppleConfig(): AppleConfig | null {
  const teamId = Deno.env.get("APPLE_TEAM_ID");
  const keyId = Deno.env.get("APPLE_KEY_ID");
  const clientId = Deno.env.get("APPLE_CLIENT_ID");
  const privateKey = Deno.env.get("APPLE_PRIVATE_KEY");
  if (!teamId || !keyId || !clientId || !privateKey) return null;
  return { teamId, keyId, clientId, privateKey };
}

export function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(input.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

// The .p8 file is PEM (PKCS#8). Secrets are often pasted with literal "\n".
export function pemToPkcs8(pem: string): Uint8Array {
  const body = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN [A-Z ]+-----/, "")
    .replace(/-----END [A-Z ]+-----/, "")
    .replace(/\s+/g, "");
  return Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
}

export async function createClientSecret(
  config: AppleConfig,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<string> {
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "pkcs8",
      pemToPkcs8(config.privateKey),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
  } catch {
    throw new AppleError("key");
  }

  const header = { alg: "ES256", kid: config.keyId, typ: "JWT" };
  const claims = {
    iss: config.teamId,
    iat: nowSeconds,
    exp: nowSeconds + CLIENT_SECRET_TTL_SECONDS,
    aud: APPLE_AUDIENCE,
    sub: config.clientId,
  };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(claims))}`;
  // WebCrypto's ECDSA signature is the raw r||s form JWT ES256 expects (no DER).
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const part = jwt.split(".")[1];
  if (!part) throw new Error("Not a JWT");
  return JSON.parse(new TextDecoder().decode(base64UrlDecode(part)));
}

// Trading the code needs no signature check on the result: the id_token comes
// straight from Apple's token endpoint over TLS in response to our request.
export async function exchangeAuthorizationCode(
  code: string,
  config: AppleConfig,
  clientSecret: string,
): Promise<{ refreshToken: string; appleUserId: string }> {
  const response = await fetch(APPLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: config.clientId,
      client_secret: clientSecret,
    }),
  });
  if (!response.ok) throw new AppleError("token", response.status);

  const data = await response.json();
  const refreshToken = typeof data.refresh_token === "string" ? data.refresh_token : null;
  const sub = typeof data.id_token === "string" ? decodeJwtPayload(data.id_token).sub : null;
  if (!refreshToken || typeof sub !== "string") throw new AppleError("token", response.status);
  return { refreshToken, appleUserId: sub };
}

export async function revokeRefreshToken(
  refreshToken: string,
  config: AppleConfig,
  clientSecret: string,
): Promise<void> {
  const response = await fetch(APPLE_REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: clientSecret,
      token: refreshToken,
      token_type_hint: "refresh_token",
    }),
  });
  // 200 with an empty body, also when the token was already invalid.
  if (response.ok) return;
  // 400 invalid_grant: the user already revoked the app in their Apple ID
  // settings (or the token expired). Nothing is left to revoke, so deleting
  // the account must go on.
  if (response.status === 400) {
    const body = await response.json().catch(() => null);
    if (body && body.error === "invalid_grant") return;
  }
  throw new AppleError("revoke", response.status);
}

// The ids Supabase stored for this user's Apple identities (Apple's `sub`).
export function appleUserIds(
  identities: { provider: string; provider_id?: string; identity_data?: Record<string, unknown> | null }[] | null | undefined,
): string[] {
  return (identities ?? [])
    .filter((identity) => identity.provider === "apple")
    .map((identity) => {
      const sub = identity.identity_data?.sub;
      return typeof sub === "string" ? sub : identity.provider_id;
    })
    .filter((id): id is string => typeof id === "string" && id.length > 0);
}
