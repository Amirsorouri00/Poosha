import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { tabs } from '@poosha/ui';
import { C } from '../../src/ui';

const icons: Record<string, string> = { today: '☀︎', closet: '👕', stylist: '✦', discover: '◎', me: '◉' };
const route: Record<string, string> = { today: 'index', closet: 'closet', stylist: 'stylist', discover: 'discover', me: 'me' };

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.ink, tabBarInactiveTintColor: C.muted, tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line }, sceneStyle: { backgroundColor: C.bg } }}>
      {tabs.map((t) => (
        <Tabs.Screen key={t.key} name={route[t.key]} options={{ title: t.label, tabBarIcon: ({ focused }) => <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.45 }}>{icons[t.key]}</Text> }} />
      ))}
    </Tabs>
  );
}
