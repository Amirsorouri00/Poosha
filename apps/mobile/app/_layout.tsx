import { I18nManager } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider } from '../src/store';
import { ReminderSync } from '../src/reminders';
import { C } from '../src/ui';

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

export default function Root() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <ReminderSync />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
          <Stack.Screen name="garment" options={{ presentation: 'modal' }} />
          <Stack.Screen name="add" options={{ presentation: 'transparentModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="review" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="item" />
          <Stack.Screen name="me" options={{ presentation: 'modal' }} />
          <Stack.Screen name="plan" />
          <Stack.Screen name="trip" />
          <Stack.Screen name="collection" />
          <Stack.Screen name="wishlist" />
          <Stack.Screen name="community" />
          <Stack.Screen name="shops" />
          <Stack.Screen name="select" options={{ gestureEnabled: false }} />
          <Stack.Screen name="u" />
          <Stack.Screen name="post" />
          <Stack.Screen name="share" />
          <Stack.Screen name="moderation" />
          <Stack.Screen name="avatar" />
          <Stack.Screen name="trip-new" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="receipt" options={{ presentation: 'fullScreenModal' }} />
        </Stack>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
