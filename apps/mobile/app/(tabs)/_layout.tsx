import { Tabs } from 'expo-router';
import { tabs } from '@poosha/ui';
import { C, Icon } from '../../src/ui';

const icons: Record<string, string> = { today: 'home', closet: 'closet', stylist: 'stylist', discover: 'discover', me: 'me' };
const route: Record<string, string> = { today: 'index', closet: 'closet', stylist: 'stylist', discover: 'discover', me: 'me' };

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.ink, tabBarInactiveTintColor: C.muted, tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line }, sceneStyle: { backgroundColor: C.bg } }}>
      {tabs.map((t) => (
        <Tabs.Screen key={t.key} name={route[t.key]} options={{ title: t.label, tabBarIcon: ({ focused }) => <Icon n={icons[t.key]} s={24} c={focused ? C.ink : '#9a9a9a'} w={focused ? 1.9 : 1.5} /> }} />
      ))}
    </Tabs>
  );
}
