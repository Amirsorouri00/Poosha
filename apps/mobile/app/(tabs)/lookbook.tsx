// Lookbook: saved looks as product flat-lays.
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { fa, faDate, unsaveLook } from '@poosha/core';
import { packingList } from '@poosha/core/trip';
import { FlatLay, Header } from '../../src/shell';
import { useStore } from '../../src/store';
import { C, IconBtn, Pill } from '../../src/ui';

export default function Lookbook() {
  const { s, up, byId } = useStore();
  const [view, setView] = useState<'looks' | 'trips'>('looks');
  const trips = s.trips ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
          <Text style={{ fontSize: 24, fontWeight: '600' }}>لوک‌بوک</Text><Text style={{ color: C.muted }}>{fa(s.saved.length)} استایل</Text>
        </View>
        <View style={{ flexDirection: 'row', backgroundColor: C.soft, borderRadius: 12, padding: 3, marginBottom: 12 }}>
          {([['looks', 'استایل‌ها'], ['trips', 'سفرها']] as const).map(([k, l]) => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: view === k }} onPress={() => setView(k)} style={{ flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: view === k ? '#fff' : 'transparent' }}><Text style={{ fontWeight: view === k ? '600' : '400', color: view === k ? C.ink : C.muted }}>{l}</Text></Pressable>)}
        </View>
        {view === 'trips' ? <View style={{ gap: 10 }}>
          <Pill title="+ سفر تازه" onPress={() => router.push('/trip-new')} />
          {trips.length ? trips.map((t) => (
            <Pressable key={t.id} onPress={() => router.push({ pathname: '/trip', params: { id: t.id } })} style={{ backgroundColor: '#fff', padding: 14, gap: 3 }}>
              <Text style={{ fontWeight: '600', textAlign: 'left' }}>{t.title}</Text>
              <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>{faDate(t.stops[0].from, { day: 'numeric', month: 'long' })} تا {faDate(t.stops[t.stops.length - 1].to, { day: 'numeric', month: 'long' })} · {fa(t.events.length)} رویداد · {fa(packingList(s.wardrobe, t).length)} تکه</Text>
            </Pressable>)) : <Text style={{ color: C.muted, textAlign: 'left' }}>برای سفر چندشهره، استایل هر روز و فهرست چمدان را بساز.</Text>}
        </View> : s.saved.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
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
