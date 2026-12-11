// Lookbook: saved looks as product flat-lays.
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { fa, unsaveLook } from '@poosha/core';
import { FlatLay, Header } from '../../src/shell';
import { useStore } from '../../src/store';
import { C, IconBtn, Pill } from '../../src/ui';

export default function Lookbook() {
  const { s, up, byId } = useStore();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
          <Text style={{ fontSize: 24, fontWeight: '600' }}>لوک‌بوک</Text><Text style={{ color: C.muted }}>{fa(s.saved.length)} استایل</Text>
        </View>
        {s.saved.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {s.saved.map((l) => (
            <View key={l.id} style={{ width: '48%', backgroundColor: '#fff', padding: 8 }}>
              <FlatLay ids={l.ids} byId={byId} height={190} />
              <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: '600', textAlign: 'left' }}>{l.title}</Text><IconBtn n="trash" label="حذف" size={32} onPress={() => up((x) => unsaveLook(x, l.id))} /></View>
            </View>))}
        </View> : <View style={{ backgroundColor: '#fff', padding: 36, alignItems: 'center', gap: 12 }}>
          <Text style={{ color: C.muted, textAlign: 'center' }}>هنوز استایلی ذخیره نکرده‌ای. در امروز یا استایلیست، نشانه‌ی ذخیره را بزن.</Text>
          <Pill title="رفتن به امروز" onPress={() => router.navigate('/')} />
        </View>}
      </ScrollView>
    </View>
  );
}
