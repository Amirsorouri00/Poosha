import { useState } from 'react';
import { View, TextInput, Image, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Bar } from '../src/social';
import { photoData } from '../src/intake';
import { useStore } from '../src/store';
import { Text } from '../src/type';
import { Pill, IconBtn, C, st, Chip } from '../src/ui';

const topics = [
  ['عکس و تشخیص', 'هر لباس را روی زمینه ساده و متضاد بگذار. در بازبینی روی مداد بزن و دسته و رنگ را اصلاح کن.'],
  ['استایل', 'در کمد روی انتخاب بزن. لباس‌ها را انتخاب کن و استایل را بزن. برای حفظ یک لباس هنگام تغییر، آن را ثابت کن.'],
  ['پرو', 'در اتاق استایل «پرو روی من» را بزن. مقایسه روی دستگاه کار می‌کند. پرو با مدل به حساب و سرور آماده نیاز دارد.'],
  ['سفر', 'در دفتر من، سفرها را باز کن. مقصد و فعالیت‌ها را انتخاب کن و از فهرست چمدان تیک بزن.'],
  ['خرید', 'در کمد به آرزوها برو. محصول را باز کن و پس از خرید انتقال به کمد را تأیید کن.'],
];
export default function Help() {
  const { s, up } = useStore(),
    [text, setText] = useState(''),
    [image, setImage] = useState<string>();
  const send = (question: string) => {
    const answer =
      topics.find(([k]) => k.split(' ').some((word) => word.length > 1 && question.includes(word)))?.[1] ??
      'برای راهنمایی یکی از موضوع‌های پایین را انتخاب کن. این گفتگو محلی است و به کارشناس ارسال نمی‌شود.';
    up((x) => ({ ...x, help: [...(x.help ?? []), { text: question, attachment: image, answer }].slice(-12) }));
    setText('');
    setImage(undefined);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar
        title="راهنمای پوشا"
        right={<IconBtn n="trash" label="پاک کردن گفتگو" onPress={() => up((x) => ({ ...x, help: [] }))} />}
      />
      <KeyboardAvoidingView
        style={{ flex: 1, padding: 16, gap: 12 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Text style={st.muted}>پیش‌نمایش پشتیبانی · پاسخ خودکار و پیوست‌ها فقط روی این دستگاه</Text>
        <ScrollView contentContainerStyle={{ gap: 8 }}>
          <Text style={st.card}>سلام! چطور می‌توانم کمکت کنم؟</Text>
          {s.help?.map((m, i) => (
            <View key={i}>
              <View
                style={{
                  alignSelf: 'flex-start',
                  padding: 14,
                  backgroundColor: C.aiBg,
                  borderRadius: 18,
                  maxWidth: '87%',
                }}
              >
                {m.attachment && (
                  <Image source={{ uri: m.attachment }} style={{ width: 130, height: 145, borderRadius: 12 }} />
                )}
                <Text>{m.text}</Text>
              </View>
              <Text style={st.card}>{m.answer}</Text>
            </View>
          ))}
        </ScrollView>
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {topics.map(([k]) => (
              <Chip key={k} label={k} onPress={() => send(k)} />
            ))}
          </ScrollView>
        </View>
        {image && (
          <View style={st.row}>
            <Image source={{ uri: image }} style={{ width: 60, height: 60 }} />
            <IconBtn label="حذف پیوست" n="close" onPress={() => setImage(undefined)} />
          </View>
        )}
        <View style={st.row}>
          <IconBtn
            n="image"
            label="پیوست"
            onPress={async () => {
              const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
              if (!r.canceled) setImage(await photoData(r.assets[0].uri, 420));
            }}
          />
          <TextInput
            value={text}
            onChangeText={setText}
            style={[st.input, { flex: 1 }]}
            placeholder="پیام تو…"
            maxLength={700}
          />
          <Pill small title="ارسال" disabled={!text.trim() && !image} onPress={() => send(text)} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
