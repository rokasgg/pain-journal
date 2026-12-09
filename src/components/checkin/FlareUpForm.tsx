import { Ionicons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, isToday, isYesterday, parseISO, subHours } from "date-fns";
import { Stack, useNavigation, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PainAreaGrid } from "@/components/checkin/PainAreaGrid";
import { ScaleSliderCard } from "@/components/checkin/ScaleSliderCard";
import { StepSegments } from "@/components/checkin/StepSegments";
import { ChoiceChips } from "@/components/flareup/ChoiceChips";
import { SelectPillGroup } from "@/components/selection";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { SettingsTextArea } from "@/components/settings/SettingsTextArea";
import { AppDatePicker } from "@/components/ui/AppDatePicker";
import { SectionTitle } from "@/components/ui/SectionTitle";
import {
  FLARE_SYMPTOM_LABEL_KEYS,
  FLARE_SYMPTOM_OPTIONS,
  FLARE_TIME_PRESETS,
  FLARE_TRIGGER_ORDER,
  FLARE_UP_STATUS_OPTIONS,
  FLARE_URGENT_SYMPTOMS,
} from "@/constants/flareUp";
import { TRIGGER_LABEL_KEYS } from "@/constants/symptoms";
import { formatShortDayLabel } from "@/lib/dates";
import {
  headerLeftWithoutGlass,
  headerRightWithoutGlass,
} from "@/lib/navigation/headerItems";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { colors } from "@/lib/theme";
import { flareUpSchema, type FlareUpFormData } from "@/lib/validations/flareUp";
import { haptics } from "@/utils/haptics";
import { toast } from "@/utils/toast";
import { useKeepFocusedInputVisible } from "@/hooks/useKeepFocusedInputVisible";
import { useStepHaptic } from "@/hooks/useStepHaptic";

export interface FlareUpFormProps {
  defaultValues?: FlareUpFormData;
  submitLabel: string;
  // Performs the actual save and reports the outcome instead of navigating
  // itself: `{ error }` on success or failure, or `undefined` when the save
  // was intentionally short-circuited — same contract as CheckinForm.
  onSubmit: (
    data: FlareUpFormData,
  ) => Promise<{ error: string | null } | undefined>;
  // Called right after a successful save — do the toast + navigation here,
  // not in onSubmit, so a short-circuited/failed save never navigates. The
  // success toast itself (toast.success, via ToastModalHost) is what plays
  // the checkmark animation now, not this form's submit button.
  onSaved?: () => void;
}

// A new flare-up opens on "now", and — per the design — "still going on".
function emptyDefaults(): FlareUpFormData {
  return {
    occurred_at: new Date().toISOString(),
    pain_level: 5,
    likely_cause: null,
    description: null,
    pain_areas: [],
    symptoms: [],
    triggers: [],
    status: "ongoing",
  };
}

type TimeChoice = (typeof FLARE_TIME_PRESETS)[number]["id"] | "custom";

// Paūmėjimas (design: assets/possible-app-design/flareups). Top to bottom:
// when it started (quick chips), how strong, still going on, where it hurts,
// other symptoms (+ a warning for hand numbness/weakness), possible triggers,
// notes, and a pinned save button.
export function FlareUpForm({
  defaultValues,
  submitLabel,
  onSubmit,
  onSaved,
}: FlareUpFormProps) {
  const keepFocusedVisible = useKeepFocusedInputVisible();
  const { t, locale } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const navigation = useNavigation();
  const [footerHeight, setFooterHeight] = useState(0);
  // Two pages: what happened (when, how bad, ongoing) and the optional details.
  const [step, setStep] = useState<1 | 2>(1);
  useStepHaptic(step);
  const [isDiscardVisible, setIsDiscardVisible] = useState(false);
  const skipGuardRef = useRef(false);
  const pendingLeaveRef = useRef<(() => void) | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Editing an existing flare-up keeps its exact time ("custom"); a new one
  // starts on "Now" and re-reads the clock at save, so a form left open
  // doesn't save a stale time.
  const [timeChoice, setTimeChoice] = useState<TimeChoice>(
    defaultValues ? "custom" : "now",
  );
  const [pickerStep, setPickerStep] = useState<
    "datetime" | "date" | "time" | null
  >(null);
  const [pendingDate, setPendingDate] = useState<Date | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isDirty },
  } = useForm<FlareUpFormData>({
    resolver: zodResolver(flareUpSchema),
    defaultValues: defaultValues ?? emptyDefaults(),
  });

  // Leaving (✕, back or swipe) with something filled in asks first.
  const isDirtyRef = useRef(false);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);
  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (skipGuardRef.current || !isDirtyRef.current) return;
      e.preventDefault();
      pendingLeaveRef.current = () => navigation.dispatch(e.data.action);
      setIsDiscardVisible(true);
    });
    return unsubscribe;
  }, [navigation]);

  // Android's hardware back steps back a page, like the check-in wizard.
  useEffect(() => {
    if (step === 1) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        setStep(1);
        return true;
      },
    );
    return () => subscription.remove();
  }, [step]);

  const goToStep = (next: 1 | 2) => {
    setStep(next);
    keepFocusedVisible.ref.current?.scrollTo({ y: 0, animated: false });
  };

  const occurredAt = useWatch({ control, name: "occurred_at" });
  const symptoms = useWatch({ control, name: "symptoms" });
  const status = useWatch({ control, name: "status" });
  const hasUrgentSymptom = symptoms.some((symptom) =>
    FLARE_URGENT_SYMPTOMS.includes(symptom),
  );

  const occurredDate = parseISO(occurredAt);
  const occurredLabel = `${
    isToday(occurredDate)
      ? t("flareUp.today")
      : isYesterday(occurredDate)
        ? t("flareUp.yesterday")
        : formatShortDayLabel(occurredDate, locale)
  }, ${format(occurredDate, "HH:mm")}`;

  const choosePreset = (id: TimeChoice, hoursAgo: number) => {
    haptics.tick();
    setTimeChoice(id);
    setValue("occurred_at", subHours(new Date(), hoursAgo).toISOString(), {
      shouldDirty: true,
    });
  };

  // iOS gets one inline date+time calendar; Android's native dialogs can't do
  // both at once, so it's date, then time.
  const openCustomTime = () => {
    haptics.tick();
    setPendingDate(occurredDate);
    setPickerStep(Platform.OS === "ios" ? "datetime" : "date");
  };

  const confirmPicker = (picked: Date) => {
    if (pickerStep === "date") {
      setPendingDate(picked);
      setPickerStep("time");
      return;
    }
    const next = new Date(picked);
    if (pickerStep === "time" && pendingDate) {
      next.setFullYear(
        pendingDate.getFullYear(),
        pendingDate.getMonth(),
        pendingDate.getDate(),
      );
    }
    const clamped = next > new Date() ? new Date() : next;
    setPickerStep(null);
    setTimeChoice("custom");
    setValue("occurred_at", clamped.toISOString(), { shouldDirty: true });
  };

  const handleSave = async (data: FlareUpFormData) => {
    setIsSubmitting(true);
    const preset = FLARE_TIME_PRESETS.find((p) => p.id === timeChoice);
    const result = await onSubmit({
      ...data,
      occurred_at: preset
        ? subHours(new Date(), preset.hoursAgo).toISOString()
        : data.occurred_at,
      // Older readers (AI prompts, the follow-up question, the visit PDF)
      // still read the single `likely_cause` text.
      likely_cause: data.triggers.length > 0 ? data.triggers.join(", ") : null,
      description: data.description?.trim() ? data.description.trim() : null,
    });

    if (!result) {
      // Save was intentionally short-circuited — just reset, no error/success UI.
      setIsSubmitting(false);
      return;
    }

    if (result.error) {
      setIsSubmitting(false);
      toast.error(result.error);
      return;
    }

    // No success animation on the button itself — the toast shown by onSaved
    // (via toast.success) already plays the checkmark, ToastModalHost.tsx.
    setIsSubmitting(false);
    skipGuardRef.current = true;
    onSaved?.();
  };

  const symptomOptions = FLARE_SYMPTOM_OPTIONS.map((value) => ({
    value,
    label: t(FLARE_SYMPTOM_LABEL_KEYS[value]),
  }));
  const triggerOptions = FLARE_TRIGGER_ORDER.map((value) => ({
    value,
    label: t(TRIGGER_LABEL_KEYS[value]),
  }));

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background dark:bg-backgroundDark"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <StepSegments step={step} totalSteps={2} />

      <ScrollView
        {...keepFocusedVisible}
        className="flex-1"
        contentContainerClassName="gap-5 px-5 pt-4"
        // The pinned footer's measured height (a runtime value) so the last
        // field can scroll clear of it.
        contentContainerStyle={{ paddingBottom: footerHeight + 16 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <View className="gap-1">
          <Text className="text-2xl font-bold text-ink dark:text-white">
            {step === 1 ? t("flareUp.stepWhat") : t("flareUp.stepDetails")}
          </Text>
          {step === 2 && (
            <Text className="text-body text-inkSecondary dark:text-gray">
              {t("flareUp.detailsHint")}
            </Text>
          )}
        </View>

        {step === 1 && (
          <>
            <View className="gap-3">
              <SectionTitle
                title={t("flareUp.occurredAt")}
                right={
                  <Text className="text-caption text-inkSecondary dark:text-gray">
                    {occurredLabel}
                  </Text>
                }
              />
              <SelectPillGroup
                compact
                options={[
                  ...FLARE_TIME_PRESETS.map((preset) => ({ value: preset.id as TimeChoice, label: t(preset.labelKey) })),
                  { value: "custom" as TimeChoice, label: t("flareUp.timeOther") },
                ]}
                value={timeChoice}
                onChange={(id) => {
                  const preset = FLARE_TIME_PRESETS.find((p) => p.id === id);
                  if (preset) choosePreset(preset.id, preset.hoursAgo);
                  else openCustomTime();
                }}
              />
            </View>

            <Controller
              control={control}
              name="pain_level"
              render={({ field: { value, onChange } }) => (
                <ScaleSliderCard
                  preset="pain"
                  title={t("flareUp.severityQuestion")}
                  value={value}
                  onChange={onChange}
                />
              )}
            />

            <View className="gap-3">
              <SectionTitle title={t("flareUp.stillOngoingQuestion")} />
              <Controller
                control={control}
                name="status"
                render={({ field: { value, onChange } }) => (
                  <View className="flex-row rounded-2xl bg-segmentTrack p-1 dark:bg-segmentTrackDark">
                    {FLARE_UP_STATUS_OPTIONS.map((option) => {
                      const isActive = value === option.value;
                      return (
                        <Pressable
                          key={option.value}
                          onPress={() => {
                            if (isActive) return;
                            haptics.tick();
                            onChange(option.value);
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isActive }}
                          className="h-12 flex-1 items-center justify-center rounded-xl"
                        >
                          {/* Always-rendered pill; only its opacity changes. */}
                          <View
                            className="absolute inset-0 rounded-xl bg-surface shadow-sm dark:bg-surfaceDark"
                            style={{ opacity: isActive ? 1 : 0 }}
                          />
                          <Text
                            className="text-label text-ink dark:text-white"
                            style={{
                              fontWeight: isActive ? "700" : "400",
                              opacity: isActive ? 1 : 0.7,
                            }}
                          >
                            {t(option.labelKey)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              />
              {status === "ongoing" && (
                <Text className="px-1 text-caption text-inkSecondary dark:text-gray">
                  {t("flareUp.ongoingHint")}
                </Text>
              )}
            </View>
          </>
        )}
        {step === 2 && (
          <>
            <View className="gap-3">
              <SectionTitle title={t("flareUp.areasQuestion")} />
              <Controller
                control={control}
                name="pain_areas"
                render={({ field: { value, onChange } }) => (
                  <PainAreaGrid value={value} onChange={onChange} />
                )}
              />
            </View>

            <View className="gap-3">
              <SectionTitle title={t("flareUp.symptomsQuestion")} optional />
              <Controller
                control={control}
                name="symptoms"
                render={({ field: { value, onChange } }) => (
                  <ChoiceChips
                    options={symptomOptions}
                    value={value}
                    onChange={onChange}
                  />
                )}
              />
              {hasUrgentSymptom && (
                <View
                  accessibilityRole="alert"
                  className="gap-2 rounded-2xl border border-[#F0C6C0] bg-[#FDEEEC] p-4 dark:border-[#5A2A25] dark:bg-[#2A1715]"
                >
                  <View className="flex-row gap-3">
                    <Ionicons
                      name="warning-outline"
                      size={22}
                      color="#B42318"
                    />
                    <Text className="flex-1 text-body text-ink dark:text-white">
                      {t("flareUp.urgentWarning")}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void Linking.openURL("tel:112")}
                    accessibilityRole="link"
                    hitSlop={8}
                    className="self-start pl-9"
                  >
                    <Text className="text-label font-bold text-red-700 dark:text-red-400">
                      {t("flareUp.call112")}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            <View className="gap-3">
              <SectionTitle title={t("flareUp.triggersQuestion")} optional />
              <Controller
                control={control}
                name="triggers"
                render={({ field: { value, onChange } }) => (
                  <ChoiceChips
                    options={triggerOptions}
                    value={value}
                    onChange={onChange}
                    allowCustom
                    customPlaceholder={t("checkin.addCustomPlaceholder")}
                  />
                )}
              />
            </View>

            <View className="gap-3">
              <SectionTitle title={t("flareUp.notesLabel")} optional />
              <Controller
                control={control}
                name="description"
                render={({ field: { value, onChange, onBlur } }) => (
                  <SettingsTextArea
                    value={value ?? ""}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder={t("flareUp.notesPlaceholder")}
                    accessibilityLabel={t("flareUp.notesLabel")}
                  />
                )}
              />
            </View>
          </>
        )}
      </ScrollView>

      <View
        onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
        className="border-t border-borderLight bg-background px-5 pt-3 dark:border-borderDark dark:bg-backgroundDark"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
        <Pressable
          onPress={() =>
            step === 1 ? goToStep(2) : void handleSubmit(handleSave)()
          }
          disabled={isSubmitting}
          accessibilityRole="button"
          className="h-14 items-center justify-center rounded-2xl bg-accent dark:bg-primaryDark"
          style={{ opacity: isSubmitting ? 0.6 : 1 }}
        >
          {isSubmitting ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text className="text-nav text-white">
              {step === 1 ? t("common.next") : submitLabel}
            </Text>
          )}
        </Pressable>
      </View>

      <Stack.Screen
        options={{
          // ✕ leaves from step 1; on step 2 the chevron goes back a page.
          ...headerLeftWithoutGlass(
            step === 1 ? (
              <Pressable
                onPress={() => router.back()}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t("flareUp.close")}
              >
                <Ionicons name="close" size={26} color={colors.primary} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => goToStep(1)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t("common.back")}
                className="active:opacity-50"
              >
                <Ionicons name="chevron-back" size={26} color={colors.accent} />
              </Pressable>
            ),
          ),
          ...headerRightWithoutGlass(
            <Text className="mr-1 text-[17px] text-inkSecondary dark:text-gray">
              {t("checkin.stepOf", { step, total: 2 })}
            </Text>,
          ),
          gestureEnabled: step === 1,
        }}
      />

      <ConfirmModal
        visible={isDiscardVisible}
        title={t("flareUp.discardTitle")}
        message={t("flareUp.discardMessage")}
        confirmLabel={t("flareUp.discardConfirm")}
        variant="destructive"
        onConfirm={() => {
          setIsDiscardVisible(false);
          skipGuardRef.current = true;
          pendingLeaveRef.current?.();
        }}
        onCancel={() => setIsDiscardVisible(false)}
      />

      <AppDatePicker
        isVisible={pickerStep !== null}
        mode={
          pickerStep === "datetime"
            ? "datetime"
            : pickerStep === "time"
              ? "time"
              : "date"
        }
        display={pickerStep === "datetime" ? "inline" : "default"}
        date={pendingDate ?? occurredDate}
        maximumDate={new Date()}
        onConfirm={confirmPicker}
        onCancel={() => setPickerStep(null)}
      />
    </KeyboardAvoidingView>
  );
}
