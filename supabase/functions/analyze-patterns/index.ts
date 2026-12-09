import Anthropic from "npm:@anthropic-ai/sdk@^0.68";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createAdminClient, requirePremium } from "../_shared/entitlement.ts";
import { aiUnavailable, requireAiConsent } from "../_shared/consent.ts";
import { recordAiUsage, reserveAiCall } from "../_shared/aiUsage.ts";

import { ABOUT_PROFILE_COLUMNS, ABOUT_PROMPT, buildAbout, TODAYS_STRESS_SELECT } from "../_shared/about.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `You are analyzing a personal neck/back pain journal for patterns the user may not notice by eyeballing a chart.

You will receive JSON with:
- "about": background on the user (see below). Use it to interpret the data, e.g. note where symptoms fall in the injury area, or check the user's hunches against their entries.
- "checkins": twice-daily entries (morning/evening) with pain_level, stiffness_level, range_of_motion, sleep fields (morning only), activity/exercise fields including exercise_hours and exercise_intensity (evening only), symptoms, triggers, notes.
- "flareUps": ad-hoc pain-spike events with pain_level, likely_cause, description, occurred_at.

Find concrete, evidence-based correlations — e.g. "pain is consistently higher the morning after >6hrs of screen time," "flare-ups cluster on days logged with poor sleep or a specific trigger," "sleeping on the stomach precedes higher morning stiffness." Only report patterns actually supported by the data provided — do not invent correlations from too few data points, and say so if the data is too sparse or noisy to conclude anything.

Only describe what came before what; never state a cause, a diagnosis or a treatment. If something looks new, severe or worsening, say it is worth mentioning to a clinician.

Respond in plain text with a short bulleted list (max 6 bullets), each bullet one or two sentences. No preamble, no markdown headers.

${ABOUT_PROMPT}`;

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  lt: "Lithuanian",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Not authenticated." }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  let locale = "en";
  try {
    const body = await req.json();
    if (typeof body?.locale === "string" && LANGUAGE_NAMES[body.locale]) {
      locale = body.locale;
    }
  } catch {
    // No/invalid JSON body — fall back to English.
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response(JSON.stringify({ error: "Not authenticated." }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Premium-only (billed model call). See _shared/entitlement.ts.
  const premium = await requirePremium(createAdminClient(), user.id, corsHeaders);
  if (!premium.ok) return premium.response;

  // The user must have AI insights on (_shared/consent.ts).
  const consent = await requireAiConsent(supabase, user.id, corsHeaders);
  if (!consent.ok) return consent.response;

  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const sinceDate = since.toISOString().slice(0, 10);

  const [
    { data: checkins, error: checkinsError },
    { data: flareUps, error: flareUpsError },
    { data: profile, error: profileError },
  ] = await Promise.all([
    supabase
      .from("checkins")
      .select(
        `type, checkin_date, pain_level, stiffness_level, range_of_motion, sleep_quality, sleep_hours, woke_up_with_pain, sleep_position, sleep_positions, activity_level, screen_time_hours, ${TODAYS_STRESS_SELECT}, did_exercises, exercise_types, exercise_hours, exercise_intensity, steps, health_workouts, symptoms, triggers, notes`,
      )
      .gte("checkin_date", sinceDate)
      .order("checkin_date"),
    supabase
      .from("flare_ups")
      .select("occurred_at, pain_level, likely_cause, description, pain_areas, symptoms, triggers")
      .gte("occurred_at", since.toISOString())
      .order("occurred_at"),
    supabase
      .from("profiles")
      .select(ABOUT_PROFILE_COLUMNS)
      .eq("id", user.id)
      .single(),
  ]);

  if (checkinsError || flareUpsError || profileError) {
    console.error("analyze-patterns: data load failed", { checkinsError: checkinsError?.code, flareUpsError: flareUpsError?.code, profileError: profileError?.code });
    return new Response(
      JSON.stringify({ error: "Failed to load data." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const entryCount = (checkins?.length ?? 0) + (flareUps?.length ?? 0);

  if (entryCount < 6) {
    return new Response(
      JSON.stringify({
        error: "Not enough data yet — log a few more check-ins over the next week or two, then try again.",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  // Reserve a call before the (billed) Claude request; refunded below if it fails.
  const admin = createAdminClient();
  const quota = await reserveAiCall(admin, user.id, "analyze-patterns", corsHeaders);
  if (!quota.ok) return quota.response;

  const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY")! });

  let response: Anthropic.Message;
  try {
    response = await anthropic.messages.create({
    model: "claude-opus-5",
    max_tokens: 1024,
    output_config: { effort: "medium" },
    system: `${SYSTEM_PROMPT}\n\nRespond in ${LANGUAGE_NAMES[locale]}.`,
    messages: [{ role: "user", content: JSON.stringify({ about: buildAbout(profile as Record<string, unknown> | null), checkins, flareUps }) }],
  });
  } catch (apiError) {
    await recordAiUsage(admin, user.id, "analyze-patterns", null, { refund: true });
    return aiUnavailable("analyze-patterns", apiError, corsHeaders);
  }

  // Tokens are counted either way; a refusal gives the reserved call back.
  await recordAiUsage(admin, user.id, "analyze-patterns", response.usage, { refund: response.stop_reason === "refusal" });

  if (response.stop_reason === "refusal") {
    return new Response(JSON.stringify({ error: "Analysis was declined. Please try again later." }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const textBlock = response.content.find((block) => block.type === "text");
  const analysis = textBlock?.text ?? "";
  const analyzedAt = new Date().toISOString();

  await supabase
    .from("profiles")
    .update({ last_pattern_analysis: analysis, last_pattern_analysis_at: analyzedAt })
    .eq("id", user.id);

  return new Response(JSON.stringify({ analysis, analyzedAt }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
