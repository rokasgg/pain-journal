import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Server-side AI consent check. Health data reaches Anthropic only while the
// user has "AI insights" on (profiles.ai_insights_enabled). The app hides the
// UI when it is off, but this is what actually enforces it.
//
// `userClient` is the caller's own (anon key + JWT) client, so RLS applies.
// Fails closed: a missing row or a DB error counts as "no consent".

export type ConsentCheck = { ok: true } | { ok: false; response: Response };

export async function requireAiConsent(
  userClient: SupabaseClient,
  userId: string,
  corsHeaders: Record<string, string>,
): Promise<ConsentCheck> {
  const { data, error } = await userClient
    .from("profiles")
    .select("ai_insights_enabled")
    .eq("id", userId)
    .maybeSingle();

  if (error) console.error("consent: profile read failed", error.code);
  if (!error && data?.ai_insights_enabled === true) return { ok: true };

  return {
    ok: false,
    response: new Response(
      JSON.stringify({ error: "AI insights are turned off.", error_code: "ai_disabled" }),
      { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    ),
  };
}

// An Anthropic failure (429, 529, network, bad key) is logged without any user
// content and answered with a fixed message instead of an unhandled 500.
export function aiUnavailable(fn: string, error: unknown, corsHeaders: Record<string, string>): Response {
  console.error(`${fn}: Claude request failed`, { status: (error as { status?: number })?.status });
  return new Response(
    JSON.stringify({ error: "The AI assistant is unavailable right now. Please try again.", error_code: "ai_unavailable" }),
    { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}
