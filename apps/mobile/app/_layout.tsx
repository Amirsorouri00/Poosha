import { Language } from '../src/type';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { useFonts } from 'expo-font';
import { Vazirmatn_400Regular } from '@expo-google-fonts/vazirmatn/400Regular';
import { Vazirmatn_700Bold } from '@expo-google-fonts/vazirmatn/700Bold';
import { I18nManager, View, Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider } from '../src/store';
import { ReminderSync } from '../src/reminders';
import { C } from '../src/ui';
import { initPhoneAgents } from '../src/onDevice';

I18nManager.allowRTL(true);
I18nManager.forceRTL(false);
if (Platform.OS !== 'web') I18nManager.swapLeftAndRightInRTL(false);
// On-device agents (development build only): cached models load now, newer ones download from the laptop in the background.
// Registering cached phone models is quick; downloads of newer versions continue in the background.
void initPhoneAgents();

export default function Root() {
  const [loaded, error] = useFonts({
    Inter: Inter_400Regular,
    InterMedium: Inter_500Medium,
    InterSemi: Inter_600SemiBold,
    Wordmark: BebasNeue_400Regular,
    Vazir: Vazirmatn_400Regular,
    VazirBold: Vazirmatn_700Bold,
  });
  if (!loaded && !error) return null;
  if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.dir = 'ltr';
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, direction: 'rtl', width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <Language>
          <StoreProvider>
            <StatusBar style="dark" />
            <ReminderSync />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
              <Stack.Screen name="garment" options={{ presentation: 'modal' }} />
              <Stack.Screen
                name="add"
                options={{
                  presentation: 'transparentModal',
                  animation: 'slide_from_bottom',
                  contentStyle: { backgroundColor: 'transparent' },
                }}
              />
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
              <Stack.Screen name="agents" />
              <Stack.Screen
                name="avatar"
                options={{ presentation: 'transparentModal', contentStyle: { backgroundColor: 'transparent' } }}
              />
              <Stack.Screen name="trip-new" options={{ presentation: 'fullScreenModal' }} />
              <Stack.Screen name="receipt" options={{ presentation: 'fullScreenModal' }} />
            </Stack>
          </StoreProvider>
        </Language>
      </View>
    </SafeAreaProvider>
  );
}
