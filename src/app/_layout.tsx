import {
  BigShouldersDisplay_600SemiBold,
  BigShouldersDisplay_800ExtraBold,
  BigShouldersDisplay_900Black,
} from '@expo-google-fonts/big-shoulders-display';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
} from '@expo-google-fonts/instrument-sans';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors, fonts } from '@/components/theme';
import { useSyncEngine } from '@/lib/sync';

SplashScreen.preventAutoHideAsync().catch(() => {});

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.paper, card: colors.paper, text: colors.ink, border: colors.line, primary: colors.ink },
};

export default function RootLayout() {
  useSyncEngine();
  const [loaded, error] = useFonts({
    BigShouldersDisplay_600SemiBold,
    BigShouldersDisplay_800ExtraBold,
    BigShouldersDisplay_900Black,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSans_700Bold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.paper },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontFamily: fonts.bold, fontSize: 17 },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.paper },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="trip/[id]/index" options={{ title: '' }} />
        <Stack.Screen name="trip/[id]/[section]" options={{ title: '' }} />
        <Stack.Screen name="new-trip" options={{ title: 'Nova viagem', presentation: 'modal' }} />
        <Stack.Screen name="join-trip" options={{ title: 'Entrar com código', presentation: 'modal' }} />
        <Stack.Screen name="stop-form" options={{ title: 'Parada', presentation: 'modal' }} />
        <Stack.Screen name="expense-form" options={{ title: 'Gasto', presentation: 'modal' }} />
        <Stack.Screen name="place-form" options={{ title: 'Hostel ou voluntariado', presentation: 'modal' }} />
        <Stack.Screen name="login" options={{ title: 'Entrar', presentation: 'modal' }} />
        <Stack.Screen name="journal-form" options={{ title: 'Diário', presentation: 'modal' }} />
        <Stack.Screen name="poll-form" options={{ title: 'Nova votação', presentation: 'modal' }} />
        <Stack.Screen name="doc-form" options={{ title: 'Carteira', presentation: 'modal' }} />
        <Stack.Screen name="budget-form" options={{ title: 'Orçamento', presentation: 'modal' }} />
        <Stack.Screen name="attraction" options={{ title: '' }} />
      </Stack>
    </ThemeProvider>
  );
}
