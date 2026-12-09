import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnalysingAnswers } from '@/components/onboarding/AnalysingAnswers';
import { OnboardingHeader } from '@/components/onboarding/OnboardingHeader';
import { OnboardingIntro } from '@/components/onboarding/OnboardingIntro';
import { OnboardingNextButton } from '@/components/onboarding/OnboardingNextButton';
import { PainLocationsField } from '@/components/onboarding/PainLocationsField';
import { StartingPictureCards } from '@/components/onboarding/StartingPictureCards';
import { WizardFooter } from '@/components/physioVisitWizard/WizardFooter';
import { PaywallContent } from '@/components/premium/PaywallContent';
import { cardOptions, OptionCardGroup, pillOptions, SelectPillGroup } from '@/components/selection';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { Input } from '@/components/ui/Input';
import {
  CHECKIN_DEPTH_OPTIONS,
  DIAGNOSED_BY_OPTIONS,
  DIAGNOSIS_STATUS_OPTIONS,
  EXERCISE_FREQUENCY_OPTIONS,
  INJURY_ONSET_PERIOD_OPTIONS,
  LIFE_STRESS_OPTIONS,
  ONBOARDING_TOTAL_STEPS,
  PAIN_CHARACTER_OPTIONS,
  PURPOSE_OPTIONS,
  SUSPECTED_TRIGGER_OPTIONS,
  WORK_HOURS_OPTIONS,
  WORK_TYPE_OPTIONS,
  WORST_TIME_OF_DAY_OPTIONS,
} from '@/constants/onboarding';
import { useKeepFocusedInputVisible } from '@/hooks/useKeepFocusedInputVisible';
import { usePremium } from '@/hooks/usePremium';
import { useUpdateProfile } from '@/hooks/useProfile';
import { useSession } from '@/hooks/useSession';
import { useStepHaptic } from '@/hooks/useStepHaptic';
import { todayLocalDate } from '@/lib/dates';
import { useTranslation } from '@/lib/i18n/useTranslation';
import {
  analysisSteps,
  approxStartDate,
  onboardingSteps,
  purposeOf,
  SKIPPABLE_STEPS,
  wantsRecovery,
  type OnboardingStepKey,
} from '@/lib/profileAnswers';
import { buildStartingPicture } from '@/lib/startingPicture';
import { colors } from '@/lib/theme';
import { useOnboardingCompleteStore } from '@/store/useOnboardingCompleteStore';
import { haptics } from '@/utils/haptics';
import type {
  CheckinDepthPreference,
  DiagnosedBy,
  DiagnosisStatus,
  ExerciseFrequency,
  InjuryOnsetPeriod,
  LifeStress,
  PrimaryGoal,
  ProfileUpdate,
  WorkHours,
  WorkType,
  WorstTimeOfDay,
} from '@/types/database.types';
import { toast } from '@/utils/toast';

const TEXT_MAX_LENGTH = 500;
const DIAGNOSIS_STATUS_OPTIONS_NOT_YET_FIRST = [
  ...DIAGNOSIS_STATUS_OPTIONS.filter((o) => o.value === 'not_yet'),
  ...DIAGNOSIS_STATUS_OPTIONS.filter((o) => o.value !== 'not_yet'),
];

interface OnboardingAnswers {
  primaryGoal: PrimaryGoal | null;
  painLocations: string[];
  painCharacter: string[];
  startDate: string | null;
  startPeriod: InjuryOnsetPeriod | null;
  whatHappened: string;
  healingStartedOn: string | null;
  diagnosisStatus: DiagnosisStatus | null;
  diagnosisText: string;
  diagnosedBy: DiagnosedBy | null;
  diagnosedOn: string | null;
  diagnosisNotes: string;
  workType: WorkType | null;
  workHours: WorkHours | null;
  lifeStress: LifeStress | null;
  exerciseFrequency: ExerciseFrequency | null;
  suspectedTriggers: string[];
  worstTimeOfDay: WorstTimeOfDay | null;
  checkinDepthPreference: CheckinDepthPreference | null;
  physioExercises: 'yes' | 'no' | null;
  aiInsightsEnabled: boolean | null;
}

const initialAnswers: OnboardingAnswers = {
  primaryGoal: null,
  painLocations: [],
  painCharacter: [],
  startDate: null,
  startPeriod: null,
  whatHappened: '',
  healingStartedOn: null,
  diagnosisStatus: null,
  diagnosisText: '',
  diagnosedBy: null,
  diagnosedOn: null,
  diagnosisNotes: '',
  workType: null,
  workHours: null,
  lifeStress: null,
  exerciseFrequency: null,
  suspectedTriggers: [],
  worstTimeOfDay: null,
  checkinDepthPreference: null,
  physioExercises: null,
  aiInsightsEnabled: null,
};

const needsWorkHours = (workType: WorkType | null) => workType === 'sitting' || workType === 'standing';
const trimmedOrNull = (text: string) => text.trim() || null;

// Can the user press Next on this step? The lifestyle steps need an answer for
// Next, but always offer "Ask me later" instead (SKIPPABLE_STEPS).
function canContinue(step: OnboardingStepKey, answers: OnboardingAnswers): boolean {
  switch (step) {
    case 'purpose':
      return answers.primaryGoal !== null;
    case 'where':
      return true;
    case 'start':
      return !!answers.startDate || !!answers.startPeriod;
    case 'diagnosis':
      return answers.diagnosisStatus === 'yes'
        ? answers.diagnosisText.trim().length > 0
        : answers.diagnosisStatus !== null;
    case 'work':
      return answers.workType !== null && (!needsWorkHours(answers.workType) || answers.workHours !== null);
    case 'stress':
      return answers.lifeStress !== null && answers.exerciseFrequency !== null;
    case 'hunches':
      return answers.suspectedTriggers.length > 0 || answers.worstTimeOfDay !== null;
    case 'prefs':
      return answers.checkinDepthPreference !== null && answers.physioExercises !== null;
    case 'ai':
      return answers.aiInsightsEnabled !== null;
  }
}

// "Ask me later" clears what was half-answered on that step, so a skipped
// step saves nothing.
function clearStep(step: OnboardingStepKey, answers: OnboardingAnswers): OnboardingAnswers {
  switch (step) {
    case 'work':
      return { ...answers, workType: null, workHours: null };
    case 'stress':
      return { ...answers, lifeStress: null, exerciseFrequency: null };
    case 'hunches':
      return { ...answers, suspectedTriggers: [], worstTimeOfDay: null };
    default:
      return answers;
  }
}

function buildProfileUpdate(answers: OnboardingAnswers): ProfileUpdate {
  const today = todayLocalDate();
  const approxDate = answers.startPeriod ? approxStartDate(answers.startPeriod, today) : null;
  const injuryStartedOn = answers.startDate ?? approxDate;
  const diagnosed = answers.diagnosisStatus === 'yes';
  const recovery = wantsRecovery(purposeOf(answers.primaryGoal));
  // A recovery start before the injury date can't be right; start it then.
  const healingStartedOn =
    recovery && answers.healingStartedOn
      ? injuryStartedOn && answers.healingStartedOn < injuryStartedOn
        ? injuryStartedOn
        : answers.healingStartedOn
      : null;

  return {
    primary_goal: answers.primaryGoal,
    pain_locations: answers.painLocations,
    pain_character: answers.painCharacter,
    injury_started_on: injuryStartedOn,
    injury_started_approx: !answers.startDate && approxDate !== null,
    injury_description: trimmedOrNull(answers.whatHappened),
    ...(healingStartedOn ? { healing_started_on: healingStartedOn } : {}),
    diagnosis_status: answers.diagnosisStatus,
    diagnosis_text: diagnosed ? trimmedOrNull(answers.diagnosisText) : null,
    diagnosed_by: diagnosed ? answers.diagnosedBy : null,
    diagnosed_on: diagnosed ? answers.diagnosedOn : null,
    diagnosis_notes: diagnosed ? trimmedOrNull(answers.diagnosisNotes) : null,
    // A professional's diagnosis already answers the Home care step ("Do you
    // know what's causing your pain?"), so it isn't asked a week later.
    ...(diagnosed
      ? { care_status: 'with_professional' as const, care_status_answered_at: new Date().toISOString() }
      : {}),
    work_type: answers.workType,
    work_hours: needsWorkHours(answers.workType) ? answers.workHours : null,
    life_stress: answers.lifeStress,
    exercise_frequency: answers.exerciseFrequency,
    suspected_triggers: answers.suspectedTriggers,
    worst_time_of_day: answers.worstTimeOfDay,
    checkin_depth_preference: answers.checkinDepthPreference,
    // "Are you doing exercises from a physio?" is the training switch.
    training_enabled: answers.physioExercises === 'yes',
    ai_insights_enabled: answers.aiInsightsEnabled ?? false,
  };
}

// Pure single-choice steps: picking an option advances, so there's no Next.
const AUTO_ADVANCE_STEPS: ReadonlySet<OnboardingStepKey> = new Set(['purpose', 'ai']);

function StepTitle({ children }: { children: ReactNode }) {
  return <Text className="text-[28px] font-bold leading-9 text-black dark:text-white">{children}</Text>;
}

function Question({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <View className="gap-1">
      <Text className="text-base font-medium text-black dark:text-white">{children}</Text>
      {hint && <Text className="text-[15px] leading-5 text-inkSecondary dark:text-gray">{hint}</Text>}
    </View>
  );
}

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const updateProfile = useUpdateProfile();
  const { user } = useSession();
  // Welcome screen before question 1 — local only (leaving mid-way already
  // loses progress by design, so reopening shows the intro again).
  const [hasStarted, setHasStarted] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<OnboardingAnswers>(initialAnswers);
  const [isSaving, setIsSaving] = useState(false);
  // After the last question: "reading your answers" (the answers are saved
  // meanwhile), then "Your starting picture", then the free-trial offer, whose
  // buttons complete onboarding. Already-Premium users skip the offer.
  const [phase, setPhase] = useState<'questions' | 'analysing' | 'picture' | 'trial'>('questions');
  const { isPremium } = usePremium();
  const [answersSaved, setAnswersSaved] = useState(false);

  const purpose = purposeOf(answers.primaryGoal);
  const steps = onboardingSteps(purpose);
  const step = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;
  useStepHaptic(step);

  const set = <K extends keyof OnboardingAnswers>(key: K, value: OnboardingAnswers[K]) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const goBack = () => (stepIndex === 0 ? setHasStarted(false) : setStepIndex((i) => i - 1));
  const goNext = () => setStepIndex((i) => Math.min(i + 1, steps.length - 1));
  const askLater = () => {
    setAnswers((prev) => clearStep(step, prev));
    goNext();
  };

  // Save everything except onboarding_completed while the analysing screen
  // runs: that flag makes the root layout leave onboarding, so it waits for
  // "Let's start". A failed save goes back to the last question, answers kept.
  const startAnalysing = async (final: OnboardingAnswers = answers) => {
    setAnswersSaved(false);
    setPhase('analysing');
    const { error } = await updateProfile.mutateAsync(buildProfileUpdate(final));
    if (error) {
      toast.error(error);
      setPhase('questions');
      return;
    }
    setAnswersSaved(true);
  };

  const handleFinish = async () => {
    setIsSaving(true);
    // Queue Home's success checkmark before saving; cleared again on error.
    useOnboardingCompleteStore.getState().markPending();
    const { error } = await updateProfile.mutateAsync({ onboarding_completed: true });
    if (error) {
      setIsSaving(false);
      useOnboardingCompleteStore.getState().consume();
      toast.error(error);
      return;
    }

    // No navigation here: the root layout's guard redirects to (tabs) as soon
    // as the refetched profile has onboarding_completed — it's the single
    // source of truth for auth/onboarding redirects. Navigating here as well
    // used to fire two overlapping fade transitions. isSaving deliberately
    // stays true so the button keeps its spinner until the screen leaves.
  };

  // The trial offer sits between the starting picture and the final save, so
  // the answers are already synced and the root guard doesn't redirect yet.
  const goToTrialOrFinish = () => {
    if (isPremium) handleFinish();
    else setPhase('trial');
  };

  if (phase === 'trial') {
    return (
      <Animated.View entering={FadeIn.duration(300)} className="flex-1">
        <PaywallContent
          subtitle={t(wantsRecovery(purpose) ? 'premium.onboarding.bodyRecovery' : 'premium.onboarding.bodyUnderstand')}
          // The ✕ is "Not now": skipping the trial finishes onboarding.
          onClose={handleFinish}
          closeLabel={t('premium.onboarding.notNow')}
          showCloseText
          // No toast here: Home opens the welcome guide's real <Modal> right
          // after the fade, which would bury the in-tree toast overlay.
          onActivated={() => {
            haptics.success();
            handleFinish();
          }}
          onUnavailable={handleFinish}
          disabled={isSaving}
        />
      </Animated.View>
    );
  }

  if (!hasStarted) {
    return (
      <SafeAreaView className="flex-1 bg-background dark:bg-backgroundDark" edges={['top']}>
        <OnboardingIntro name={user?.user_metadata?.name as string | undefined} onStart={() => setHasStarted(true)} />
      </SafeAreaView>
    );
  }

  if (phase === 'analysing') {
    return (
      <SafeAreaView className="flex-1 bg-background dark:bg-backgroundDark" edges={['top', 'bottom']}>
        <Animated.View entering={FadeIn.duration(300)} className="flex-1">
          <AnalysingAnswers
            steps={analysisSteps({
              diagnosed: answers.diagnosisStatus === 'yes' && answers.diagnosisText.trim().length > 0,
              painAreas: answers.painLocations.length,
              answeredUsualDay: answers.workType !== null || answers.lifeStress !== null,
              hunches: answers.suspectedTriggers.filter((h) => h !== 'dont_know').length,
              quickCheckins: answers.checkinDepthPreference === 'quick',
            })}
            ready={answersSaved}
            onDone={() => setPhase('picture')}
          />
        </Animated.View>
      </SafeAreaView>
    );
  }

  if (phase === 'picture') {
    const cards = buildStartingPicture({
      purpose,
      workType: answers.workType,
      workHours: answers.workHours,
      lifeStress: answers.lifeStress,
      suspectedTriggers: answers.suspectedTriggers,
      worstTimeOfDay: answers.worstTimeOfDay,
    });
    return (
      <SafeAreaView className="flex-1 bg-background dark:bg-backgroundDark" edges={['top']}>
        <Animated.View entering={FadeIn.duration(300)} className="flex-1">
          <ScrollView className="flex-1" contentContainerClassName="gap-5 px-6 py-8">
            <View className="gap-2">
              <StepTitle>{t('startingPicture.title')}</StepTitle>
              <Text className="text-[15px] leading-5 text-inkSecondary dark:text-gray">
                {t('startingPicture.subtitle')}
              </Text>
            </View>
            <StartingPictureCards cards={cards} />
          </ScrollView>
          <WizardFooter>
            <Pressable
              onPress={() => setPhase('questions')}
              disabled={isSaving}
              className="flex-1 items-center rounded-lg border border-borderLight py-3 dark:border-borderDark"
            >
              <Text className="font-semibold text-black dark:text-white">{t('common.back')}</Text>
            </Pressable>
            <Pressable
              onPress={goToTrialOrFinish}
              disabled={isSaving}
              className="flex-1 items-center rounded-lg bg-primary py-3 disabled:opacity-50 dark:bg-primaryDark"
            >
              {isSaving ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text className="font-semibold text-white">{t('startingPicture.start')}</Text>
              )}
            </Pressable>
          </WizardFooter>
        </Animated.View>
      </SafeAreaView>
    );
  }

  const recovery = wantsRecovery(purpose);
  const canGoNext = canContinue(step, answers);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-backgroundDark" edges={['top', 'bottom']}>
      <Animated.View entering={FadeIn.duration(300)} className="flex-1">
        {/* Back on question 1 returns to the welcome intro. */}
        <OnboardingHeader step={stepIndex + 1} totalSteps={ONBOARDING_TOTAL_STEPS} onBack={goBack} />

        <ScrollView
          {...keepFocusedVisible}
          className="flex-1"
          contentContainerClassName="gap-7 px-5 py-6"
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="interactive"
        >
          {step === 'purpose' && (
            <View className="gap-3">
              <StepTitle>{t('onboarding.purposeQuestion')}</StepTitle>
              <Text className="text-[15px] leading-5 text-inkSecondary dark:text-gray">{t('onboarding.purposeHint')}</Text>
              <OptionCardGroup
                autoAdvance
                onAdvance={goNext}
                options={cardOptions(t, PURPOSE_OPTIONS)}
                value={answers.primaryGoal}
                onChange={(v) => set('primaryGoal', v)}
              />
            </View>
          )}

          {step === 'where' && (
            <>
              <View className="gap-3">
                <StepTitle>{t('onboarding.locationsQuestion')}</StepTitle>
                <PainLocationsField value={answers.painLocations} onChange={(v) => set('painLocations', v)} />
              </View>
              <View className="gap-3">
                <Question>{t('onboarding.characterQuestion')}</Question>
                <SelectPillGroup
                  multiple
                  options={[...pillOptions(t, PAIN_CHARACTER_OPTIONS), { value: 'other', label: t('onboarding.characterOther') }]}
                  value={answers.painCharacter}
                  onChange={(v) => set('painCharacter', v)}
                />
              </View>
            </>
          )}

          {step === 'start' && (
            <>
              <View className="gap-3">
                <StepTitle>{t('onboarding.onsetQuestion')}</StepTitle>
                <DatePickerField
                  value={answers.startDate}
                  onChange={(date) => {
                    set('startDate', date);
                    set('startPeriod', null);
                  }}
                  maximumDate={new Date()}
                />
                <Text className="text-xs text-inkSecondary dark:text-gray">{t('onboarding.onsetOrApprox')}</Text>
                <OptionCardGroup
                  options={cardOptions(t, INJURY_ONSET_PERIOD_OPTIONS)}
                  value={answers.startPeriod}
                  onChange={(value) => {
                    set('startPeriod', value);
                    set('startDate', null);
                  }}
                />
              </View>
              {recovery && (
                <View className="gap-3">
                  <Question hint={t('onboarding.recoveryStartHint')}>{t('onboarding.recoveryStartQuestion')}</Question>
                  <DatePickerField
                    value={answers.healingStartedOn}
                    onChange={(date) => set('healingStartedOn', date)}
                    maximumDate={new Date()}
                  />
                </View>
              )}
              <Input
                label={t('onboarding.whatHappenedLabel')}
                placeholder={t('onboarding.whatHappenedPlaceholder')}
                value={answers.whatHappened}
                onChangeText={(text) => set('whatHappened', text)}
                maxLength={TEXT_MAX_LENGTH}
                multiline
                inputClassName="h-24"
              />
            </>
          )}

          {step === 'diagnosis' && (
            <>
              <View className="gap-3">
                <StepTitle>
                  {t(recovery ? 'onboarding.diagnosisQuestion' : 'onboarding.diagnosisQuestionLight')}
                </StepTitle>
                <Text className="text-[15px] leading-5 text-inkSecondary dark:text-gray">{t('onboarding.diagnosisHint')}</Text>
                <OptionCardGroup
                  // "Not yet" first when the user is here to understand their pain.
                  options={cardOptions(t, recovery ? DIAGNOSIS_STATUS_OPTIONS : DIAGNOSIS_STATUS_OPTIONS_NOT_YET_FIRST)}
                  value={answers.diagnosisStatus}
                  onChange={(v) => set('diagnosisStatus', v)}
                />
              </View>
              {answers.diagnosisStatus === 'yes' && (
                <>
                  <Input
                    label={t('onboarding.diagnosisTextLabel')}
                    placeholder={t('onboarding.diagnosisTextPlaceholder')}
                    value={answers.diagnosisText}
                    onChangeText={(text) => set('diagnosisText', text)}
                    maxLength={200}
                  />
                  <Text className="-mt-3 text-xs text-inkSecondary dark:text-gray">
                    {t('onboarding.diagnosisTextHint')}
                  </Text>
                  <View className="gap-3">
                    <Question>{t('onboarding.diagnosedByQuestion')}</Question>
                    <SelectPillGroup
                      options={pillOptions(t, DIAGNOSED_BY_OPTIONS)}
                      value={answers.diagnosedBy}
                      // Re-tapping the chosen one clears it.
                      onChange={(v) => set('diagnosedBy', v === answers.diagnosedBy ? null : v)}
                    />
                  </View>
                  <View className="gap-3">
                    <Question>{t('onboarding.diagnosedOnQuestion')}</Question>
                    <DatePickerField
                      value={answers.diagnosedOn}
                      onChange={(date) => set('diagnosedOn', date)}
                      maximumDate={new Date()}
                    />
                  </View>
                  <Input
                    label={t('onboarding.diagnosisNotesLabel')}
                    placeholder={t('onboarding.diagnosisNotesPlaceholder')}
                    value={answers.diagnosisNotes}
                    onChangeText={(text) => set('diagnosisNotes', text)}
                    maxLength={TEXT_MAX_LENGTH}
                    multiline
                    inputClassName="h-24"
                  />
                </>
              )}
            </>
          )}

          {step === 'work' && (
            <>
              <View className="gap-3">
                <StepTitle>{t('onboarding.workQuestion')}</StepTitle>
                <OptionCardGroup
                  options={cardOptions(t, WORK_TYPE_OPTIONS)}
                  value={answers.workType}
                  onChange={(v) => set('workType', v)}
                />
              </View>
              {needsWorkHours(answers.workType) && (
                <View className="gap-3">
                  <Question>
                    {t(answers.workType === 'sitting' ? 'onboarding.hoursSitting' : 'onboarding.hoursStanding')}
                  </Question>
                  <OptionCardGroup
                    options={cardOptions(t, WORK_HOURS_OPTIONS)}
                    value={answers.workHours}
                    onChange={(v) => set('workHours', v)}
                  />
                </View>
              )}
            </>
          )}

          {step === 'stress' && (
            <>
              <View className="gap-3">
                <StepTitle>{t('onboarding.lifeStressQuestion')}</StepTitle>
                <OptionCardGroup
                  options={cardOptions(t, LIFE_STRESS_OPTIONS)}
                  value={answers.lifeStress}
                  onChange={(v) => set('lifeStress', v)}
                />
              </View>
              <View className="gap-3">
                <Question>{t('onboarding.exerciseQuestion')}</Question>
                <OptionCardGroup
                  options={cardOptions(t, EXERCISE_FREQUENCY_OPTIONS)}
                  value={answers.exerciseFrequency}
                  onChange={(v) => set('exerciseFrequency', v)}
                />
              </View>
            </>
          )}

          {step === 'hunches' && (
            <>
              <View className="gap-3">
                <StepTitle>{t('onboarding.hunchesQuestion')}</StepTitle>
                <Text className="text-[15px] leading-5 text-inkSecondary dark:text-gray">{t('onboarding.hunchesHint')}</Text>
                <SelectPillGroup
                  multiple
                  options={pillOptions(t, SUSPECTED_TRIGGER_OPTIONS)}
                  value={answers.suspectedTriggers}
                  onChange={(v) =>
                    // "I don't know" and the real hunches exclude each other.
                    set(
                      'suspectedTriggers',
                      v.at(-1) === 'dont_know' ? ['dont_know'] : v.filter((value) => value !== 'dont_know'),
                    )
                  }
                />
              </View>
              <View className="gap-3">
                <Question>{t('onboarding.worstTimeQuestion')}</Question>
                <OptionCardGroup
                  options={cardOptions(t, WORST_TIME_OF_DAY_OPTIONS)}
                  value={answers.worstTimeOfDay}
                  onChange={(v) => set('worstTimeOfDay', v)}
                />
              </View>
            </>
          )}

          {step === 'prefs' && (
            <>
              <View className="gap-3">
                <StepTitle>{t('onboarding.depthQuestion')}</StepTitle>
                <OptionCardGroup
                  options={cardOptions(t, CHECKIN_DEPTH_OPTIONS)}
                  value={answers.checkinDepthPreference}
                  onChange={(v) => set('checkinDepthPreference', v)}
                />
              </View>
              <View className="gap-3">
                <Question hint={t('onboarding.physioExercisesHint')}>
                  {t('onboarding.physioExercisesQuestion')}
                </Question>
                <OptionCardGroup<'yes' | 'no'>
                  options={cardOptions(t, [
                    { value: 'yes', labelKey: 'common.yes' },
                    { value: 'no', labelKey: 'common.no' },
                  ])}
                  value={answers.physioExercises}
                  onChange={(v) => set('physioExercises', v)}
                />
              </View>
            </>
          )}

          {step === 'ai' && (
            <View className="gap-3">
              <StepTitle>{t('onboarding.step4Title')}</StepTitle>
              <Text className="text-base font-medium text-black dark:text-white">{t('onboarding.aiQuestion')}</Text>
              <Text className="text-[15px] leading-5 text-inkSecondary dark:text-gray">{t('onboarding.aiExplanation')} {t('settings.aiInsightsInfo')}</Text>
              <OptionCardGroup<'yes' | 'no'>
                autoAdvance
                // The pick isn't in `answers` yet when this fires, so pass it along.
                onAdvance={(v) => startAnalysing({ ...answers, aiInsightsEnabled: v === 'yes' })}
                options={cardOptions(t, [
                  { value: 'yes', labelKey: 'onboarding.aiYes' },
                  { value: 'no', labelKey: 'onboarding.aiNo' },
                ])}
                value={answers.aiInsightsEnabled === null ? null : answers.aiInsightsEnabled ? 'yes' : 'no'}
                onChange={(v) => set('aiInsightsEnabled', v === 'yes')}
              />
            </View>
          )}

          {SKIPPABLE_STEPS.has(step) && (
            <Pressable accessibilityRole="button" onPress={askLater} className="items-center py-2 active:opacity-60">
              <Text className="text-[15px] font-semibold text-accent">{t('onboarding.askLater')}</Text>
            </Pressable>
          )}
        </ScrollView>

        {/* The single-choice steps move on by themselves after a pick. */}
        {!AUTO_ADVANCE_STEPS.has(step) && (
          <OnboardingNextButton
            label={t(isLast ? 'onboarding.finish' : 'common.next')}
            disabled={!canGoNext}
            onPress={() => (isLast ? startAnalysing() : goNext())}
          />
        )}
      </Animated.View>
    </SafeAreaView>
  );
}
