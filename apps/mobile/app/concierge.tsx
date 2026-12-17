import { useState } from 'react';
import { View, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { today, faDate } from '@poosha/core';
import { useStore } from '../src/store';
import { Bar } from '../src/social';
import { Text } from '../src/type';
import { Pill, Chip, Screen, st } from '../src/ui';

export default function Concierge() {
  const { s, up } = useStore(),
    [city, setCity] = useState(s.profile.city),
    [count, setCount] = useState('تا ۲۰ لباس'),
    [date, setDate] = useState(''),
    [review, setReview] = useState(false);
  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + 1 + i);
    return today(d);
  });
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Bar title="همیار کمد" />
      <Screen>
        <View style={{ gap: 14 }}>
          <Text style={st.h1}>ثبت یک‌جای کمد</Text>
          <Text style={st.muted}>
            پیش‌نمایش هماهنگی برای عکاسی و دسته‌بندی لباس‌ها. هیچ درخواستی ارسال یا رزرو نمی‌شود.
          </Text>
          {s.bookings?.map((b) => (
            <View key={b.date} style={[st.card, { gap: 10 }]}>
              <Text style={st.h3}>
                {b.city} · {faDate(b.date)}
              </Text>
              <Text>{b.count} · برنامه آزمایشی</Text>
              <Pill title="افزودن عکس‌های کمد" onPress={() => router.replace('/add')} />
              <Pill
                kind="outline"
                title="لغو برنامه"
                onPress={() => up((x) => ({ ...x, bookings: x.bookings?.filter((a) => a.date !== b.date) }))}
              />
            </View>
          ))}
          {review ? (
            <View style={[st.card, { gap: 12 }]}>
              <Text style={st.h3}>
                {city} · {faDate(date)}
              </Text>
              <Text>{count}</Text>
              <Pill
                title="ذخیره برنامه آزمایشی"
                onPress={() => {
                  up((x) => ({
                    ...x,
                    bookings: [{ city, count, date }, ...(x.bookings ?? []).filter((a) => a.date !== date)],
                  }));
                  setReview(false);
                  setDate('');
                }}
              />
              <Pill kind="outline" title="ویرایش" onPress={() => setReview(false)} />
            </View>
          ) : (
            <>
              <TextInput style={st.input} value={city} placeholder="شهر" onChangeText={setCity} />
              <View style={st.wrap}>
                {['تا ۲۰ لباس', '۲۰ تا ۵۰', 'بیش از ۵۰'].map((k) => (
                  <Chip key={k} label={k} on={count === k} onPress={() => setCount(k)} />
                ))}
              </View>
              <Text style={st.h3}>روز پیشنهادی</Text>
              <View style={st.wrap}>
                {dates.map((k) => (
                  <Chip key={k} label={faDate(k)} on={date === k} onPress={() => setDate(k)} />
                ))}
              </View>
              <Pill title="بازبینی" disabled={!city.trim() || !date} onPress={() => setReview(true)} />
            </>
          )}
        </View>
      </Screen>
    </SafeAreaView>
  );
}
