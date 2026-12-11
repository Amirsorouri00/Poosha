import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Screen, st } from '../../src/ui';

// Inspiration feed, community and shopping arrive in M5/M7 (see PLAN.md). Shown honestly as not yet available.
export default function Discover() {
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <Text style={st.h1}>کشف</Text>
        <View style={[st.card, { alignItems: 'center', paddingVertical: 40 }]}>
          <Text style={{ fontSize: 34 }}>◎</Text>
          <Text style={[st.h3, { marginTop: 8, textAlign: 'center' }]}>به‌زودی</Text>
          <Text style={[st.muted, { textAlign: 'center', marginTop: 6 }]}>الهام‌ها، استایل دوستان و خرید هوشمند در نسخه‌های بعدی اضافه می‌شوند.</Text>
        </View>
      </Screen>
    </SafeAreaView>
  );
}
