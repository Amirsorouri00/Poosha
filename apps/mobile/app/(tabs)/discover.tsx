import { Text, View } from 'react-native';
import { Header } from '../../src/shell';
import { C, Icon, Screen, st } from '../../src/ui';

// Inspiration feed, community and shopping arrive in M5/M7 (see PLAN.md). Shown honestly as not yet available.
export default function Discover() {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header />
      <Screen>
        <Text style={st.h1}>کشف</Text>
        <View style={[st.card, { alignItems: 'center', paddingVertical: 40 }]}>
          <Icon n="bulb" s={32} />
          <Text style={[st.h3, { marginTop: 8, textAlign: 'center' }]}>به‌زودی</Text>
          <Text style={[st.muted, { textAlign: 'center', marginTop: 6 }]}>الهام‌ها، استایل دوستان و خرید هوشمند در نسخه‌های بعدی اضافه می‌شوند.</Text>
        </View>
      </Screen>
    </View>
  );
}
