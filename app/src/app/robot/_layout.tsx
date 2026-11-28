import { Tabs } from 'expo-router';
import { ChartLineUp, GearSix, ListChecks, Pulse } from 'phosphor-react-native';
import type { ColorValue } from 'react-native';

import { useTheme } from '@/ui/ThemeProvider';

/** The robot, once attached: Live · Skills · Stats · Settings. */
export default function RobotLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.colors.accent,
        tabBarInactiveTintColor: t.colors.textFaint,
        tabBarStyle: { backgroundColor: t.colors.surface, borderTopColor: t.colors.border },
        tabBarLabelStyle: { fontFamily: t.fonts.body },
        sceneStyle: { backgroundColor: t.colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Live', tabBarIcon: (p) => <TabIcon Icon={Pulse} {...p} size={t.sizes.iconLg} /> }}
      />
      <Tabs.Screen
        name="skills"
        options={{ title: 'Skills', tabBarIcon: (p) => <TabIcon Icon={ListChecks} {...p} size={t.sizes.iconLg} /> }}
      />
      <Tabs.Screen
        name="stats"
        options={{ title: 'Stats', tabBarIcon: (p) => <TabIcon Icon={ChartLineUp} {...p} size={t.sizes.iconLg} /> }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: (p) => <TabIcon Icon={GearSix} {...p} size={t.sizes.iconLg} /> }}
      />
    </Tabs>
  );
}

function TabIcon({
  Icon,
  color,
  focused,
  size,
}: {
  Icon: typeof Pulse;
  color: ColorValue;
  focused: boolean;
  size: number;
}) {
  // The tab bar passes a widened ColorValue; it is always one of our string tokens.
  return <Icon size={size} color={String(color)} weight={focused ? 'fill' : 'regular'} />;
}
