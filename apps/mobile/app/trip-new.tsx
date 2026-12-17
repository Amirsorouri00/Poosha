// New trip: consecutive cities with a number of nights each, starting on a chosen day. Optional forecast.
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { fa, faDate, today, uid } from '@poosha/core';
import { CITIES, fetchTripForecast } from '@poosha/core/weather';
import { newTrip, planTrip, tripErrors, upsertTrip } from '@poosha/core/trip';
import { useStore } from '../src/store';
import { saveFc } from '../src/tripfc';
import { C, Chip, IconBtn, Pill } from '../src/ui';

const plus = (d: string, n: number) => {
  const x = new Date(d + 'T12:00:00');
  x.setDate(x.getDate() + n);
  return today(x);
};
const Step = ({
  v,
  set,
  min,
  max,
  label,
}: {
  v: number;
  set: (n: number) => void;
  min: number;
  max: number;
  label: string;
}) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <Pressable
      accessibilityLabel={'کم کردن ' + label}
      onPress={() => set(Math.max(min, v - 1))}
      style={{
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: C.soft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 18 }}>−</Text>
    </Pressable>
    <Text style={{ minWidth: 60, textAlign: 'center' }}>{label}</Text>
    <Pressable
      accessibilityLabel={'افزودن ' + label}
      onPress={() => set(Math.min(max, v + 1))}
      style={{
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: C.soft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 18 }}>+</Text>
    </Pressable>
  </View>
);

export default function TripNew() {
  const { s, up } = useStore();
  const [title, setTitle] = useState('');
  const [offset, setOffset] = useState(7);
  const [legs, setLegs] = useState([
    { city: 'تهران', days: 2 },
    { city: 'شیراز', days: 3 },
  ]);
  const [wx, setWx] = useState(!!s.profile.weather);
  const [busy, setBusy] = useState(false);
  const start = plus(today(), offset);
  let d = start;
  const stops = legs.map((l) => {
    const st = { city: l.city, from: d, to: plus(d, l.days - 1) };
    d = plus(d, l.days);
    return st;
  });
  const errs = tripErrors(stops);
  const set = (i: number, p: Partial<(typeof legs)[0]>) =>
    setLegs((x) => x.map((y, j) => (j === i ? { ...y, ...p } : y)));
  const make = async () => {
    setBusy(true);
    const t = newTrip(title, stops, uid);
    const fc = wx ? await fetchTripForecast(t.stops) : {};
    await saveFc(t.id, fc);
    const out = planTrip(s.wardrobe, t, fc, s.profile.taste).trip;
    up((x) => upsertTrip(x, out));
    setBusy(false);
    router.replace({ pathname: '/trip', params: { id: out.id } });
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 }}>
        <IconBtn n="close" label="بستن" onPress={() => router.back()} />
        <Text style={{ fontWeight: '600' }}>سفر تازه</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={'نام سفر: ' + legs.map((l) => l.city).join('، ')}
          style={{ borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, textAlign: 'right' }}
        />
        <View style={{ gap: 6 }}>
          <Text style={{ color: C.muted, fontSize: 13, textAlign: 'left' }}>شروع</Text>
          <Step v={offset} set={setOffset} min={0} max={120} label={faDate(start, { day: 'numeric', month: 'long' })} />
        </View>
        {legs.map((l, i) => (
          <View key={i} style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: C.bg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, fontWeight: '600', textAlign: 'left' }}>
                {fa(i + 1)}. {l.city} · {faDate(stops[i].from, { day: 'numeric', month: 'short' })} تا{' '}
                {faDate(stops[i].to, { day: 'numeric', month: 'short' })}
              </Text>
              {legs.length > 1 && (
                <IconBtn
                  n="close"
                  label="حذف شهر"
                  size={32}
                  onPress={() => setLegs((x) => x.filter((_, j) => j !== i))}
                />
              )}
            </View>
            <TextInput
              placeholder="نام مقصد"
              value={l.city}
              onChangeText={(city) => set(i, { city })}
              style={{ padding: 12, borderRadius: 12, backgroundColor: '#fff', textAlign: 'right' }}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {Object.keys(CITIES).map((c) => (
                <Chip key={c} label={c} on={l.city === c} onPress={() => set(i, { city: c })} />
              ))}
            </ScrollView>
            <Step v={l.days} set={(n) => set(i, { days: n })} min={1} max={14} label={`${fa(l.days)} روز`} />
          </View>
        ))}
        <Text
          onPress={() => setLegs((x) => [...x, { city: 'اصفهان', days: 2 }])}
          style={{ textDecorationLine: 'underline', textAlign: 'left' }}
        >
          + شهر دیگر
        </Text>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: wx }}
          onPress={() => setWx((v) => !v)}
          style={{ flexDirection: 'row', gap: 8 }}
        >
          <View
            style={{
              width: 20,
              height: 20,
              borderRadius: 5,
              borderWidth: 1.5,
              borderColor: C.ink,
              backgroundColor: wx ? C.ink : 'transparent',
            }}
          />
          <Text style={{ flex: 1, fontSize: 13, textAlign: 'left' }}>
            از پیش‌بینی هوا استفاده کن (فقط نام شهرها به Open-Meteo فرستاده می‌شود؛ تا ۱۶ روز آینده)
          </Text>
        </Pressable>
        {errs.map((e) => (
          <Text key={e} style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>
            {e}
          </Text>
        ))}
        <Pill
          title={busy ? 'در حال ساختن…' : 'ساختن استایل‌ها و چمدان'}
          disabled={!!errs.length || busy}
          onPress={make}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
