import { createClient } from "npm:@supabase/supabase-js@2";

import {
  appleUserIds,
  AppleError,
  createClientSecret,
  readAppleConfig,
  revokeRefreshToken,
} from "../_shared/appleRevoke.ts";

// Permanently deletes the calling user's account and all their data.
// Required for App Store review (guideline 5.1.1(v): apps with account
// creation must offer in-app account deletion).
//
// The user is identified ONLY from their own session (anon client + their
// Authorization header) — never from the request body — and the deletion
// itself uses the service-role key, which is available to edge functions as
// SUPABASE_SERVICE_ROLE_KEY and never ships in the app.
//
// Accounts that sign in with Apple: Apple requires revoking the user's Apple
// tokens when the account is deleted. apple-link stored the refresh token at
// sign-in; it is revoked here BEFORE anything is deleted, so a failure leaves
// the account intact and the user can retry. Needs the secrets APPLE_TEAM_ID,
// APPLE_KEY_ID, APPLE_CLIENT_ID (the bundle ID) and APPLE_PRIVATE_KEY (the .p8
// text). The user id still comes only from the session, never from the body.
//
// Rows are deleted table by table rather than relying on FK cascades: several
// tables were created in the Supabase dashboard and their cascade setup isn't
// guaranteed. Deploy with: supabase functions deploy delete-account

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Children before parents. muscle_findings go with physio_assessments
// (assessment_id FK, on delete cascade).
const USER_TABLES = [
  "experiment_days",
  "experiments",
  "exercise_logs",
  "routines",
  "exercises",
  "physio_assessments",
  "flare_ups",
  "checkins",
  "reminder_settings",
  "subscriptions",
  "ai_usage",
  "apple_tokens",
] as const;

const AVATAR_BUCKET = "avatars";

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

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const appleIds = appleUserIds(user.identities ?? []);
  if (appleIds.length > 0) {
    // The refresh token apple-link stored at sign-in. Never sent to the app.
    const { data: tokenRow, error: tokenError } = await admin
      .from("apple_tokens")
      .select("refresh_token")
      .eq("user_id", user.id)
      .maybeSingle();
    if (tokenError) {
      console.error("delete-account: reading the Apple token failed", tokenError.code);
      return json({ error: "Could not finish with Apple.", error_code: "apple_revoke_failed" }, 500);
    }
    if (!tokenRow?.refresh_token) {
      // Signed in with Apple before tokens were stored (or apple-link failed):
      // signing out and in again with Apple stores one. Nothing is deleted.
      return json({ error: "Apple sign-in must be refreshed.", error_code: "apple_token_missing" }, 409);
    }

    const config = readAppleConfig();
    if (!config) {
      // Fail closed and loudly rather than skip the revocation Apple requires.
      console.error("delete-account: Apple secrets are not configured");
      return json({ error: "Could not finish with Apple.", error_code: "apple_revoke_failed" }, 500);
    }

    try {
      const clientSecret = await createClientSecret(config);
      await revokeRefreshToken(tokenRow.refresh_token, config, clientSecret);
    } catch (error) {
      // Log the step and HTTP status only, never tokens or the key.
      console.error("delete-account: Apple revoke failed", error instanceof AppleError ? error.message : "unknown");
      return json({ error: "Could not finish with Apple.", error_code: "apple_revoke_failed" }, 502);
    }
  }

  // muscle_findings hang off physio_assessments. Delete them explicitly so
  // erasure doesn't depend on the FK being "on delete cascade".
  const { data: assessments } = await admin.from("physio_assessments").select("id").eq("user_id", user.id);
  const assessmentIds = (assessments ?? []).map((row: { id: string }) => row.id);
  if (assessmentIds.length > 0) {
    const { error } = await admin.from("muscle_findings").delete().in("assessment_id", assessmentIds);
    if (error && error.code !== "PGRST205" && error.code !== "42P01") {
      console.error("delete-account: muscle_findings failed", error.code);
      return json({ error: "Could not delete your data. Please try again." }, 500);
    }
  }

  for (const table of USER_TABLES) {
    const { error } = await admin.from(table).delete().eq("user_id", user.id);
    // A table whose migration was never run has nothing to delete; don't let
    // it block the account deletion (PGRST205 = not in the schema cache,
    // 42P01 = undefined table).
    if (error && (error.code === "PGRST205" || error.code === "42P01")) continue;
    if (error) {
      console.error("delete-account: table delete failed", { table, code: error.code });
      return json({ error: "Could not delete your data. Please try again." }, 500);
    }
  }

  const { error: profileError } = await admin.from("profiles").delete().eq("id", user.id);
  if (profileError) {
    console.error("delete-account: profile delete failed", profileError.code);
    return json({ error: "Could not delete your data. Please try again." }, 500);
  }

  // Avatar files live under `${userId}/...` — best-effort; a leftover image
  // must not block account deletion.
  // list() returns at most 100 entries, so repeat until the folder is empty
  // (bounded, in case remove() keeps failing).
  for (let page = 0; page < 20; page++) {
    const { data: files } = await admin.storage.from(AVATAR_BUCKET).list(user.id, { limit: 100 });
    if (!files || files.length === 0) break;
    const { error: removeError } = await admin.storage
      .from(AVATAR_BUCKET)
      .remove(files.map((file) => `${user.id}/${file.name}`));
    if (removeError) break;
  }

  const { error: authError } = await admin.auth.admin.deleteUser(user.id);
  if (authError) {
    console.error("delete-account: auth delete failed", authError.status);
    return json({ error: "Could not delete your account. Please try again." }, 500);
  }

  return json({ deleted: true });
});
