import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View, type ColorValue } from 'react-native';

import { colors, fonts } from '@/components/theme';
import { tap } from '@/components/ui';

type IconPair = [React.ComponentProps<typeof Ionicons>['name'], React.ComponentProps<typeof Ionicons>['name']];

/** Ícone da aba: cheio quando ativa, contorno quando não. */
function TabIcon({ pair: [on, off], color, focused }: { pair: IconPair; color: ColorValue; focused: boolean }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Ionicons name={focused ? on : off} size={23} color={color as string} />
    </View>
  );
}

const icon = (pair: IconPair) => {
  const render = ({ color, focused }: { color: ColorValue; focused: boolean }) => <TabIcon pair={pair} color={color} focused={focused} />;
  return render;
};

export default function TabLayout() {
  return (
    <Tabs
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11.5 },
        tabBarStyle: {
          backgroundColor: colors.paper,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.line,
          elevation: 0,
          height: Platform.OS === 'ios' ? 86 : 66,
          paddingTop: 8,
        },
        sceneStyle: { backgroundColor: colors.paper },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Viagens', tabBarIcon: icon(['airplane', 'airplane-outline']) }} />
      <Tabs.Screen name="explorar" options={{ title: 'Explorar', tabBarIcon: icon(['compass', 'compass-outline']) }} />
      <Tabs.Screen name="mapa" options={{ title: 'Mapa', tabBarIcon: icon(['map', 'map-outline']) }} />
      <Tabs.Screen name="lugares" options={{ title: 'Hostels', tabBarIcon: icon(['bed', 'bed-outline']) }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icon(['person', 'person-outline']) }} />
    </Tabs>
  );
}
