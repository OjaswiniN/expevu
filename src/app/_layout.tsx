
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import { Lobster_400Regular } from '@expo-google-fonts/lobster';
import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Palette } from '@/constants/theme';
import { processDueSalaryPlans } from '@/lib/salary-schedule';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Lobster_400Regular });

  useEffect(() => {
    let active = true;
    const processSalary = () => {
      processDueSalaryPlans().catch((error: unknown) => {
        console.error('Could not process scheduled salary entries:', error);
      });
    };
    const processWhenActive = () => {
      if (AppState.currentState === 'active') processSalary();
    };

    processSalary();
    const subscription = AppState.addEventListener('change', (state) => {
      if (active && state === 'active') processSalary();
    });
    const interval = setInterval(processWhenActive, 60 * 60 * 1000);

    return () => {
      active = false;
      subscription.remove();
      clearInterval(interval);
    };
  }, []);

  if (!fontsLoaded && !fontError) {
    return <View style={styles.fontLoading} />;
  }

  if (fontError) {
    console.error('Could not load the display font:', fontError);
  }

  return (
    <ThemeProvider value={DefaultTheme}>
      <AnimatedSplashOverlay />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Palette.paper },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="settings/profile" />
        <Stack.Screen name="settings/my-banks" />
        <Stack.Screen name="settings/salary" />
        <Stack.Screen name="settings/backup" />
        <Stack.Screen name="settings/investments" />
        <Stack.Screen name="settings/insurance" />
      </Stack>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  fontLoading: {
    flex: 1,
    backgroundColor: Palette.paper,
  },
});
