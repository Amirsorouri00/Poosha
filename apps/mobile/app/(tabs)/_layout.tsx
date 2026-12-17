import { Tabs } from 'expo-router';
import { Dock } from '../../src/shell';
import { C } from '../../src/ui';

// The central dock action opens intake. Stylist opens from Today or item details.
export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <Dock {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'امروز' }} />
      <Tabs.Screen name="discover" options={{ title: 'کشف' }} />
      <Tabs.Screen name="stylist" options={{ title: 'استایلیست' }} />
      <Tabs.Screen name="closet" options={{ title: 'کمد' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      <Tabs.Screen name="lookbook" options={{ title: 'دفتر من' }} />
    </Tabs>
  );
}
