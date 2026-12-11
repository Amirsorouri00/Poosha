import { Tabs } from 'expo-router';
import { Dock } from '../../src/shell';
import { C } from '../../src/ui';

// Dock order matches @poosha/ui tabs: Today, Discover, Stylist (orb), Closet, Lookbook. Profile is the header avatar.
export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <Dock {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'امروز' }} />
      <Tabs.Screen name="discover" options={{ title: 'کشف' }} />
      <Tabs.Screen name="stylist" options={{ title: 'استایلیست' }} />
      <Tabs.Screen name="closet" options={{ title: 'کمد' }} />
      <Tabs.Screen name="lookbook" options={{ title: 'لوک‌بوک' }} />
    </Tabs>
  );
}
