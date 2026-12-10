import '../../global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Platform, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppSplashScreen } from '@/components/AppSplashScreen';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ProfileLoadError } from '@/components/ProfileLoadError';
import { HeaderBackButton } from '@/components/ui/HeaderBackButton';
import { TrainingCelebrationHost } from '@/components/oak/TrainingCelebrationHost';
import { WateringCelebrationHost } from '@/components/WateringCelebrationHost';
import { KeyboardDoneBar } from '@/components/ui/KeyboardDoneBar';
import { ToastModalHost } from '@/components/ui/ToastModalHost';
import { useAppLifecycle } from '@/hooks/useAppLifecycle';
import { useTodayCheckins } from '@/hooks/useCheckins';
import { usePremium, usePremiumLifecycle } from '@/hooks/usePremium';
import { useProfile } from '@/hooks/useProfile';
import { useSession } from '@/hooks/useSession';
import { useSyncReminderNotifications } from '@/hooks/useSyncReminderNotifications';
import { resolveAuthRedirect } from '@/lib/authRedirect';
import { startNetworkMonitoring } from '@/utils/network';
import { useTranslation } from '@/lib/i18n/useTranslation';
import { queryClient } from '@/lib/queryClient';
import { initSentry, setSentryUser, wrapWithSentry } from '@/lib/sentry';
import { colors } from '@/lib/theme';

initSentry();

SplashScreen.preventAutoHideAsync().catch(() => { });

const MIN_SPLASH_MS = 3000;

// Routes presented as modal sheets (`presentation: 'modal'` below). They have
// no back button, so they don't get the custom iOS back item. Keep in sync
// when changing a screen's presentation.
const MODAL_SHEET_ROUTES = new Set([
  'flare-up/new',
  'flare-up/edit/[id]',
  'history/[kind]/[id]',
  'history/day/[date]',
  'history/patterns',
  'physio-visit/edit/[id]',
]);

function RootLayoutNav() {
  const { session, isLoading, passwordRecovery } = useSession();
  const { profile, isLoading: profileLoading, isError: profileFailed, isPaused: profilePaused, refetch: refetchProfile } = useProfile();
  const { isLoading: todayLoading } = useTodayCheckins();
  // Also a prefetch, like profile: gates know the entitlement before Home shows.
  const { isLoading: premiumLoading } = usePremium();
  const { t } = useTranslation();
  const segments = useSegments();
  const router = useRouter();
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  // Offline cold start: don't let the secondary prefetches (today's check-ins,
  // premium) hold the splash forever; after a few seconds they load in the
  // background and the profile error screen / Home can show.
  const [splashPatienceOver, setSplashPatienceOver] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSplashPatienceOver(true), 5000);
    return () => clearTimeout(id);
  }, []);
  const isDark = useColorScheme() === 'dark';
  // Tracks whether the *previous* render had a session, so we can tell a
  // fresh sign-in (null -> session) apart from every other re-render.
  const wasAuthenticatedRef = useRef(false);

  useSyncReminderNotifications();
  useAppLifecycle();
  useEffect(() => startNetworkMonitoring(), []);
  usePremiumLifecycle();

  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  const userId = session?.user.id ?? null;
  useEffect(() => {
    setSentryUser(userId);
  }, [userId]);

  useEffect(() => {
    const timeout = setTimeout(() => setMinTimeElapsed(true), MIN_SPLASH_MS);
    return () => clearTimeout(timeout);
  }, []);

  // Re-run the minimum-splash-time gate on every fresh sign-in, not just on
  // cold app boot. Without this, the timer (started once above) has almost
  // always already elapsed by the time someone finishes typing their
  // credentials and taps "Log In" — so the splash barely flashed on the
  // login -> tabs transition even though it's the same handoff the cold-boot
  // splash was built for.
  useEffect(() => {
    const isAuthenticated = !!session;
    // Verifying a reset code also signs in, but the user is only passing
    // through to "New password": no 3 s splash for that.
    if (isAuthenticated && !wasAuthenticatedRef.current && !passwordRecovery) {
      setMinTimeElapsed(false);
      const timeout = setTimeout(() => setMinTimeElapsed(true), MIN_SPLASH_MS);
      wasAuthenticatedRef.current = true;
      return () => clearTimeout(timeout);
    }
    wasAuthenticatedRef.current = isAuthenticated;
  }, [session, passwordRecovery]);

  const isAuthenticated = !!session;
  // profile is auto-created by the on_auth_user_created DB trigger, so once
  // authenticated it should exist; treat a still-missing row as "not
  // onboarded yet" rather than crashing the redirect logic.
  // A failed load (offline cold start) is not "not onboarded": finishing
  // onboarding would overwrite the real profile, consent flag included.
  const profileLoadFailed = isAuthenticated && (profileFailed || profilePaused) && !profile;
  const needsOnboarding = isAuthenticated && !profileLoadFailed && !profile?.onboarding_completed;

  // All redirect rules live in lib/authRedirect.ts (tested). Cast: the
  // generated route types don't list routes added since the last typegen.
  // Null while session/profile are still loading (nothing to decide yet).
  const redirectTarget =
    isLoading || profileLoading
      ? null
      : resolveAuthRedirect({
          isAuthenticated,
          segments: segments as readonly string[],
          needsOnboarding,
          passwordRecovery,
        });

  useEffect(() => {
    if (redirectTarget) router.replace(redirectTarget as Href);
  }, [redirectTarget, router]);

  const prefetching = !splashPatienceOver && (todayLoading || premiumLoading);
  const showSplash = isLoading || profileLoading || prefetching || !minTimeElapsed;

  if (showSplash) {
    return <AppSplashScreen />;
  }

  if (profileLoadFailed) {
    return <ProfileLoadError onRetry={() => void refetchProfile()} />;
  }

  return (
    <ErrorBoundary>
      {/* The navigator remounts on its default route (Home) when the splash
          ends, so e.g. a brand-new user would see Home for a second or two
          before the guard's redirect to onboarding/login lands. While a
          redirect is still pending, the splash stays on top (same look, no
          fade-in) and covers it. The Stack stays mounted underneath so the
          replace can actually run. */}
      <Stack
        screenOptions={({ route, navigation }) => ({
          headerShown: false,
          // Explicit (not native-stack's implicit 'default') so plain-push
          // screens slide the same way on iOS and Android — Android's
          // implicit default can render as an inconsistent fade/scale
          // depending on OS/RN Screens version.
          animation: 'slide_from_right',
          // Every header blends into the screen behind it: same colour as
          // the page background, no hairline. (Deliberately not
          // `headerTransparent`, which floats the header over content that
          // doesn't inset for it.)
          headerStyle: { backgroundColor: isDark ? colors.backgroundDark : colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.primary,
          headerTitleStyle: { color: isDark ? colors.white : colors.black },
          // iOS 26 draws a "Liquid Glass" bubble behind the native back
          // button that can't be turned off; a custom item with
          // hidesSharedBackground can. Skipped on modal sheets (no back
          // button there — they swipe down to close).
          ...(Platform.OS === 'ios' && navigation.canGoBack() && !MODAL_SHEET_ROUTES.has(route.name)
            ? {
                unstable_headerLeftItems: () => [
                  {
                    type: 'custom' as const,
                    element: (
                      <HeaderBackButton
                        label={route.name.startsWith('settings/') ? t('tabs.settings') : undefined}
                      />
                    ),
                    hidesSharedBackground: true,
                  },
                ],
              }
            : {}),
        })}
      >
        {/* Reached via router.replace (auth/onboarding/tabs mode switches),
            not a user-initiated push — a directional slide would misread as
            "entering a sub-page", so fade instead. */}
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        {/* Pushed like every other settings sub-page; Save lives in the
            screen's own headerRight (set via Stack.Screen options there). */}
        <Stack.Screen
          name="settings/edit-profile"
          options={{
            headerShown: true,
            title: t('screenTitles.editProfile'),
            headerBackTitle: t('tabs.settings'),
          }}
        />
        <Stack.Screen
          name="settings/about-me"
          options={{
            headerShown: true,
            title: t('screenTitles.aboutMe'),
            headerBackTitle: t('tabs.settings'),
          }}
        />
        <Stack.Screen
          name="settings/injury-info"
          options={{
            headerShown: true,
            title: t('screenTitles.injuryInfo'),
            headerTitleAlign: 'center',
            headerBackButtonDisplayMode: 'minimal',
            // Background + no shadow come from screenOptions.
            headerTintColor: colors.accent,
            // Chevron-only on iOS too: overrides screenOptions' "‹ Settings" custom back item.
            ...(Platform.OS === 'ios'
              ? {
                unstable_headerLeftItems: () => [
                  {
                    type: 'custom' as const,
                    element: <HeaderBackButton color={colors.accent} />,
                    hidesSharedBackground: true,
                  },
                ],
              }
              : {}),
          }}
        />
        {/* Settings sub-pages (src/app/settings/) are pushed pages with a
            "‹ Settings" back button, not modal sheets — the new settings design. */}
        <Stack.Screen
          name="settings/change-password"
          options={{
            headerShown: true,
            title: t('screenTitles.changePassword'),
            headerBackTitle: t('tabs.settings'),
          }}
        />
        <Stack.Screen
          name="settings/language"
          options={{
            headerShown: true,
            title: t('screenTitles.language'),
            headerBackTitle: t('tabs.settings'),
          }}
        />
        <Stack.Screen
          name="settings/notifications"
          options={{
            headerShown: true,
            title: t('screenTitles.notifications'),
            headerBackTitle: t('tabs.settings'),
          }}
        />
        <Stack.Screen
          name="checkin/[type]"
          options={{
            headerShown: true, title: t('screenTitles.checkin'),
            headerBackTitle: t('tabs.home'),
            headerBackButtonDisplayMode: 'minimal',
          }}

        />
        <Stack.Screen
          name="checkin/backfill"
          options={{
            headerShown: true, title: t('screenTitles.backfillCheckin'), headerBackTitle: t('tabs.home'), headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="checkin/edit/[id]"
          options={{ headerShown: true, title: t('screenTitles.editCheckin') }}
        />
        <Stack.Screen
          name="flare-up/new"
          options={{
            headerShown: true, title: t('screenTitles.logFlareUp'), headerBackTitle: t('tabs.home'), headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="flare-up/edit/[id]"
          options={{
            presentation: 'modal', animation: 'slide_from_bottom', headerShown: true, title: t('screenTitles.editFlareUp'),
          }}
        />
        <Stack.Screen
          name="history/[kind]/[id]"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            headerShown: true,
            title: t('screenTitles.entryDetails'),
          }}
        />
        <Stack.Screen
          name="history/day/[date]"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            headerShown: true,
            title: t('screenTitles.dayDetails'),
          }}
        />
        <Stack.Screen
          name="history/patterns"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            headerShown: true,
            title: t('screenTitles.patternAnalysis'),
          }}
        />
        <Stack.Screen
          name="history/physio-summary"
          options={{
            headerShown: true,
            title: t('screenTitles.physioSummary'),
            headerBackTitle: '',
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        {/* Immersive story takeover, not a form sheet — fullScreenModal (no
            swipe-to-dismiss sheet chrome) + fade, closed via its own ✕. */}
        <Stack.Screen
          name="wrap/[month]"
          options={{ presentation: 'fullScreenModal', animation: 'fade', headerShown: false }}
        />
        {__DEV__ && (
          <Stack.Screen
            name="dev/oak-celebrations"
            options={{ headerShown: true, title: t('dev.oakPreview.title'), headerBackButtonDisplayMode: 'minimal' }}
          />
        )}
        <Stack.Screen
          name="training/log"
          options={{
            headerShown: true,
            title: t('screenTitles.logTraining'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="training/exercises"
          options={{
            headerShown: true,
            title: t('screenTitles.myExercises'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="training/exercise/[id]"
          options={{
            headerShown: true,
            title: t('screenTitles.editExercise'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="training/preset/[id]"
          options={{
            headerShown: true,
            title: t('screenTitles.editPreset'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="routine/new"
          options={{
            headerShown: true,
            title: t('screenTitles.newRoutine'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="routine/review"
          options={{
            headerShown: true,
            title: t('screenTitles.reviewRoutine'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen name="physio-visit/new" options={{ headerShown: false }} />
        <Stack.Screen
          name="physio-visit/edit/[id]"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
            headerShown: true,
            title: t('screenTitles.editPhysioVisit'),
          }}
        />
        <Stack.Screen
          name="physio-visit/[id]"
          options={{
            headerShown: true,
            title: t('screenTitles.physioVisitDetails'),
            headerBackTitle: '',
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="history/physio-visits"
          options={{
            headerShown: true,
            title: t('screenTitles.physioVisits'),
            headerBackTitle: t('tabs.home'),
          }}
        />
        <Stack.Screen
          name="history/physio-focus"
          options={{
            headerShown: true,
            title: t('screenTitles.physioFocusDetail'),
            headerBackTitle: t('tabs.insights'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="insights/flare-ups"
          options={{
            headerShown: true,
            title: t('screenTitles.flareUps'),
            headerBackTitle: t('tabs.insights'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="insights/visit"
          options={{
            headerShown: true,
            title: t('screenTitles.visit'),
            headerBackTitle: t('tabs.insights'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="insights/experiments"
          options={{
            headerShown: true,
            title: t('screenTitles.experiments'),
            headerBackTitle: t('tabs.insights'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="insights/experiment/new"
          options={{
            headerShown: true,
            title: t('screenTitles.newExperiment'),
            headerBackTitle: t('tabs.insights'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        <Stack.Screen
          name="insights/experiment/[id]"
          options={{
            headerShown: true,
            title: t('screenTitles.experiment'),
            headerBackTitle: t('tabs.insights'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
        {/* Free vs Premium (CLAUDE.md "Premium"): a plain pushed page, never
            a sheet that can be dragged down. Full screen with its own ✕
            (design: assets/possible-app-design/subscription). */}
        <Stack.Screen name="paywall" options={{ headerShown: false }} />
        <Stack.Screen
          name="insights/chat"
          options={{
            headerShown: true,
            title: t('screenTitles.aiChat'),
            headerBackTitle: t('tabs.insights'),
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
      </Stack>
      <ToastModalHost />
      <WateringCelebrationHost />
      <TrainingCelebrationHost />
      <KeyboardDoneBar />
      {redirectTarget ? (
        <View className="absolute inset-0" pointerEvents="auto">
          <AppSplashScreen instant />
        </View>
      ) : null}
    </ErrorBoundary>
  );
}

function RootLayout() {
  return (
    // Required for any react-native-gesture-handler gesture (e.g. the
    // PainTrendChart scrubber) — expo-router doesn't mount one itself.
    // `style` rather than className: GestureHandlerRootView isn't a
    // NativeWind-interop'd component.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <RootLayoutNav />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

export default wrapWithSentry(RootLayout);
