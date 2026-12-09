import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Daily caps on billed AI calls (supabase_ai_usage_migration.sql). A message
// is reserved atomically BEFORE the Claude call, then its tokens are added
// (or the message refunded) afterwards. The day is UTC.

export const CHAT_FEATURE = "chat";
export const CHAT_DAILY_MESSAGES = 30;
// Second guard: a few very long conversations can't run up the bill either.
export const CHAT_DAILY_TOKENS = 400_000;

// Per-feature daily caps for the one-shot AI functions (the chat keeps its own
// constants above). Generous for real use, tight enough that a script looping
// over an Opus call can't run up the bill.
export const AI_FEATURE_LIMITS = {
  "analyze-patterns": { messages: 10, tokens: 300_000 },
  "physio-summary": { messages: 10, tokens: 300_000 },
  "physio-focus": { messages: 20, tokens: 300_000 },
  "generate-routine": { messages: 15, tokens: 400_000 },
} as const;

export type AiFeature = keyof typeof AI_FEATURE_LIMITS;

export type UsageCheck = { ok: true; remaining: number } | { ok: false; response: Response };

/** `admin` must be a service-role client (only it can call the RPCs). */
export function consumeChatMessage(
  admin: SupabaseClient,
  userId: string,
  corsHeaders: Record<string, string>,
): Promise<UsageCheck> {
  return consumeAiMessage(admin, userId, CHAT_FEATURE, CHAT_DAILY_MESSAGES, CHAT_DAILY_TOKENS, corsHeaders);
}

/** Reserve one call of a one-shot AI function BEFORE the Claude call. */
export function reserveAiCall(
  admin: SupabaseClient,
  userId: string,
  feature: AiFeature,
  corsHeaders: Record<string, string>,
): Promise<UsageCheck> {
  const limits = AI_FEATURE_LIMITS[feature];
  return consumeAiMessage(admin, userId, feature, limits.messages, limits.tokens, corsHeaders);
}

async function consumeAiMessage(
  admin: SupabaseClient,
  userId: string,
  feature: string,
  maxMessages: number,
  maxTokens: number,
  corsHeaders: Record<string, string>,
): Promise<UsageCheck> {
  const { data, error } = await admin.rpc("consume_ai_message", {
    p_user: userId,
    p_feature: feature,
    p_max_messages: maxMessages,
    p_max_tokens: maxTokens,
  });

  if (error) {
    // Fail closed: without the table/RPC we can't bound the cost.
    console.error("aiUsage: consume_ai_message failed", error.message);
    return {
      ok: false,
      response: new Response(JSON.stringify({ error: "The AI assistant is unavailable right now." }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }),
    };
  }

  if (typeof data !== "number") {
    return {
      ok: false,
      response: new Response(
        JSON.stringify({ error: "Daily limit reached.", error_code: "ai_limit_reached" }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      ),
    };
  }

  return { ok: true, remaining: Math.max(0, maxMessages - data) };
}

export interface CallUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

export function recordChatUsage(
  admin: SupabaseClient,
  userId: string,
  usage: CallUsage | null,
  options: { refund: boolean },
): Promise<void> {
  return recordAiUsage(admin, userId, CHAT_FEATURE, usage, options);
}

/** Best-effort: logs and never throws. `refund` gives the reserved call back. */
export async function recordAiUsage(
  admin: SupabaseClient,
  userId: string,
  feature: string,
  usage: CallUsage | null,
  { refund }: { refund: boolean },
): Promise<void> {
  const input =
    (usage?.input_tokens ?? 0) + (usage?.cache_read_input_tokens ?? 0) + (usage?.cache_creation_input_tokens ?? 0);
  const output = usage?.output_tokens ?? 0;
  try {
    const { error } = await admin.rpc("record_ai_usage", {
      p_user: userId,
      p_feature: feature,
      p_input: input,
      p_output: output,
      p_refund: refund,
    });
    if (error) console.error("aiUsage: record_ai_usage failed", error.message);
  } catch (e) {
    console.error("aiUsage: record_ai_usage threw", e instanceof Error ? e.message : String(e));
  }
}
