import { createClient } from "npm:@supabase/supabase-js@2";

import {
  appleUserIds,
  AppleError,
  createClientSecret,
  exchangeAuthorizationCode,
  readAppleConfig,
} from "../_shared/appleRevoke.ts";

// Called by the app right after a successful Sign in with Apple. It trades the
// one-time authorization code Apple just gave the app for a refresh token and
// stores it, so that delete-account can revoke it later WITHOUT asking the user
// to confirm with Apple a second time (iOS cancelled that second sheet).
//
// The user id comes only from the session, never from the body. The code is
// single use and valid for about 5 minutes, so the app calls this immediately.
// Needs the secrets APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_CLIENT_ID and
// APPLE_PRIVATE_KEY, and supabase_apple_tokens_migration.sql.
// Deploy with: supabase functions deploy apple-link

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Not authenticated." }, 401);

  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) return json({ error: "Not authenticated." }, 401);

  // Only accounts that actually have an Apple identity.
  const appleIds = appleUserIds(user.identities ?? []);
  if (appleIds.length === 0) return json({ error: "Not an Apple account." }, 400);

  let body: { authorizationCode?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // handled below
  }
  const code = typeof body.authorizationCode === "string" ? body.authorizationCode : "";
  if (!code) return json({ error: "Missing authorization code." }, 400);

  const config = readAppleConfig();
  if (!config) {
    console.error("apple-link: Apple secrets are not configured");
    return json({ error: "Apple sign-in is not configured." }, 500);
  }

  try {
    const clientSecret = await createClientSecret(config);
    const { refreshToken, appleUserId } = await exchangeAuthorizationCode(code, config, clientSecret);
    // The token must belong to THIS account's Apple identity.
    if (!appleIds.includes(appleUserId)) return json({ error: "Apple account mismatch." }, 409);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await admin
      .from("apple_tokens")
      .upsert(
        { user_id: user.id, refresh_token: refreshToken, updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
    if (error) {
      console.error("apple-link: store failed", error.code);
      return json({ error: "Could not save." }, 500);
    }
  } catch (error) {
    // Step and HTTP status only, never tokens or the key.
    console.error("apple-link: failed", error instanceof AppleError ? error.message : "unknown");
    return json({ error: "Could not link Apple." }, 502);
  }

  return json({ linked: true });
});
