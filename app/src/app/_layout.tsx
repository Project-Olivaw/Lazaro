import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initController } from '@/features/connection/controller';
import { hasRobot } from '@/features/connection/logic/machine';
import { useConnection } from '@/features/connection/store';
import { useSettings } from '@/features/settings/store';
import { setHapticsEnabled } from '@/lib/haptics';
import { useAppFonts } from '@/ui/fonts';
import { ThemeProvider, useTheme } from '@/ui/ThemeProvider';
import { ToastHost } from '@/ui/ToastHost';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useAppFonts();
  const hydrated = useSettings((s) => s.hydrated);
  const themeMode = useSettings((s) => s.prefs.themeMode);
  const haptics = useSettings((s) => s.prefs.haptics);

  useEffect(() => initController(), []);
  useEffect(() => setHapticsEnabled(haptics), [haptics]);

  const ready = (fontsLoaded || !!fontError) && hydrated;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider mode={themeMode}>
        <Routes />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/**
 * Navigation follows the connection in exactly two places: a robot answering takes you to the
 * robot tabs, and losing it for good (disconnect, give-up, a new connect) takes you to Connect.
 * Lost and reconnecting are drawn in place, over the last known state.
 */
function useConnectionNavigation() {
  const router = useRouter();
  const segments = useSegments();
  const tag = useConnection((s) => s.state.tag);
  const attached = useConnection((s) => hasRobot(s.state));
  const inRobot = segments[0] === 'robot';
  useEffect(() => {
    if (tag === 'connected' && !inRobot) router.replace('/robot');
    if (!attached && inRobot) router.replace('/');
  }, [tag, attached, inRobot, router]);
}

function Routes() {
  const t = useTheme();
  useConnectionNavigation();
  return (
    <>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.colors.bg }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="robot" options={{ gestureEnabled: false }} />
      </Stack>
      <ToastHost />
    </>
  );
}
