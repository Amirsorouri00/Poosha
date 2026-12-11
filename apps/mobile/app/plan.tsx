// Calendar (from the header date): the next two weeks with planned looks, and recent wear history.
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { faDate, today, unplan } from '@poosha/core';
import { FlatLay } from '../src/shell';
import { useStore } from '../src/store';
import { C, IconBtn } from '../src/ui';

export default function Plan() {
  const { s, up, byId } = useStore();
  const days = Array.from({ length: 17 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i - 3); return today(d); });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, backgroundColor: '#fff' }}>
        <IconBtn n="back" label="بازگشت" onPress={() => router.back()} /><Text style={{ fontSize: 16, fontWeight: '600' }}>تقویم</Text><View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}>
        {days.map((d) => { const p = s.plan.find((x) => x.date === d); const t = d === today(); return (
          <View key={d} style={{ backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: t ? 1.5 : 0, borderColor: C.ink }}>
            <View style={{ width: 48, alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: t ? '800' : '500' }}>{faDate(d, { day: 'numeric' })}</Text><Text style={{ fontSize: 11, color: C.muted }}>{faDate(d, { weekday: 'short' })}</Text></View>
            {p ? <>
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '600', textAlign: 'left' }}>{p.title}</Text>{p.worn && <Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>پوشیده شد</Text>}</View>
              <View style={{ width: 90 }}><FlatLay ids={p.ids} byId={byId} height={80} /></View>
              <IconBtn n="close" label="حذف" size={32} onPress={() => up((x) => unplan(x, p.id))} />
            </> : <Pressable style={{ flex: 1 }} onPress={() => router.navigate('/lookbook')}><Text style={{ color: C.muted, textAlign: 'left' }}>{s.saved.length ? '— از لوک‌بوک یا امروز برنامه بریز' : '—'}</Text></Pressable>}
          </View>); })}
      </ScrollView>
    </SafeAreaView>
  );
}
