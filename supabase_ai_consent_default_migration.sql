-- AI insights send health data to Anthropic, so consent must be an explicit yes.
-- New profile rows default to "off"; the onboarding AI question sets it.
alter table public.profiles
  alter column ai_insights_enabled set default false;

-- Anyone who hasn't finished onboarding never saw the question: reset them to off.
update public.profiles
  set ai_insights_enabled = false
  where onboarding_completed = false;
