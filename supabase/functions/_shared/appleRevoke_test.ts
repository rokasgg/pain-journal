import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import {
  appleUserIds,
  base64UrlEncode,
  createClientSecret,
  decodeJwtPayload,
  pemToPkcs8,
  revokeRefreshToken,
} from "./appleRevoke.ts";

async function makeKey() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  let binary = "";
  for (const byte of pkcs8) binary += String.fromCharCode(byte);
  const body = btoa(binary).match(/.{1,64}/g)!.join("\n");
  return { pair, pem: `-----BEGIN PRIVATE KEY-----\n${body}\n-----END PRIVATE KEY-----\n` };
}

Deno.test("base64UrlEncode has no padding or +/ characters", () => {
  assertEquals(base64UrlEncode(new Uint8Array([251, 255, 254])), "-__-");
  assertEquals(base64UrlEncode("a"), "YQ");
});

Deno.test("pemToPkcs8 accepts real newlines and literal \\n", async () => {
  const { pem } = await makeKey();
  const real = pemToPkcs8(pem);
  const literal = pemToPkcs8(pem.replace(/\n/g, "\\n"));
  assert(real.length > 60);
  assertEquals(real, literal);
});

Deno.test("createClientSecret builds a valid ES256 JWT for Apple", async () => {
  const { pair, pem } = await makeKey();
  const jwt = await createClientSecret(
    { teamId: "TEAM123456", keyId: "KEY1234567", clientId: "com.rokas.oakwise", privateKey: pem },
    1_700_000_000,
  );
  const [h, p, s] = jwt.split(".");
  const header = JSON.parse(atob(h.replace(/-/g, "+").replace(/_/g, "/")));
  assertEquals(header.alg, "ES256");
  assertEquals(header.kid, "KEY1234567");
  assertEquals(decodeJwtPayload(jwt), {
    iss: "TEAM123456",
    iat: 1_700_000_000,
    exp: 1_700_000_300,
    aud: "https://appleid.apple.com",
    sub: "com.rokas.oakwise",
  });

  const signature = Uint8Array.from(
    atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")),
    (c) => c.charCodeAt(0),
  );
  assertEquals(signature.length, 64); // raw r||s, not DER
  const valid = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    pair.publicKey,
    signature,
    new TextEncoder().encode(`${h}.${p}`),
  );
  assert(valid);
});

Deno.test("createClientSecret rejects a broken key without leaking it", async () => {
  const error = await assertRejects(() =>
    createClientSecret({ teamId: "T", keyId: "K", clientId: "c", privateKey: "not a key" })
  );
  assert(!String((error as Error).message).includes("not a key"));
});

Deno.test("appleUserIds picks Apple identities only", () => {
  assertEquals(
    appleUserIds([
      { provider: "email", provider_id: "u1" },
      { provider: "apple", provider_id: "001.fallback", identity_data: { sub: "001.abc" } },
      { provider: "apple", provider_id: "001.second" },
    ]),
    ["001.abc", "001.second"],
  );
  assertEquals(appleUserIds(null), []);
});

const REVOKE_CONFIG = { teamId: "TEAM123456", keyId: "KEY1234567", clientId: "com.example.app", privateKey: "unused" };

async function revokeWithResponse(response: Response) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => Promise.resolve(response);
  try {
    await revokeRefreshToken("token", REVOKE_CONFIG, "secret");
  } finally {
    globalThis.fetch = realFetch;
  }
}

Deno.test("revokeRefreshToken treats an already-revoked token (invalid_grant) as success", async () => {
  await revokeWithResponse(new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
});

Deno.test("revokeRefreshToken still fails on other Apple errors", async () => {
  await assertRejects(() =>
    revokeWithResponse(new Response(JSON.stringify({ error: "invalid_client" }), { status: 400 }))
  );
  await assertRejects(() => revokeWithResponse(new Response("", { status: 500 })));
});
