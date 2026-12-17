import { useFrame, center } from '../src/frame';
import { router } from 'expo-router';
import { Wordmark } from '../src/shell';
import { useState } from 'react';
import { View, TextInput, Image, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';

import * as ImagePicker from 'expo-image-picker';

import { photoData } from '../src/intake';
import { useStore } from '../src/store';
import { Text } from '../src/type';
import { IconBtn, C, st, Chip } from '../src/ui';

const topics = [
  ['عکس و تشخیص', 'هر لباس را روی زمینه ساده و متضاد بگذار. در بازبینی روی مداد بزن و دسته و رنگ را اصلاح کن.'],
  [
    'استایل',
    'در کمد روی انتخاب بزن. لباس‌ها را انتخاب کن و استایل را بزن. برای حفظ یک لباس هنگام تغییر، آن را ثابت کن.',
  ],
  [
    'پرو',
    'در اتاق استایل «پرو روی من» را بزن. مقایسه روی دستگاه کار می‌کند. پرو با مدل به حساب و سرور آماده نیاز دارد.',
  ],
  ['سفر', 'در دفتر من، سفرها را باز کن. مقصد و فعالیت‌ها را انتخاب کن و از فهرست چمدان تیک بزن.'],
  ['خرید', 'در کمد به آرزوها برو. محصول را باز کن و پس از خرید انتقال به کمد را تأیید کن.'],
];
export default function Help() {
  const { s, up } = useStore(),
    [text, setText] = useState(''),
    [image, setImage] = useState<string>();
  const { dir, t, top } = useFrame();
  const english = [
    [
      'Photos',
      'Place one piece on a plain, contrasting background. In review, tap the pencil to correct its color or category.',
    ],
    ['Styling', 'Choose Select in Closet, select items, then Style. Tap a layer in the editor to lock it.'],
    [
      'Try on',
      'Open the avatar in the editor. Manual fitting runs locally. Generated fitting requires a connected model.',
    ],
    ['Trips', 'Go to Profile, open Trips and choose a destination. Add activities and check off your packing list.'],
    ['Shopping', 'Open Wishlist in Closet. After buying an item, choose I own this and confirm.'],
  ];
  const [menu, open] = useState(false);
  const choices = dir === 'rtl' ? topics : english;
  const send = (question: string) => {
    const answer =
      [...choices, ...topics].find(([k]) =>
        k.split(' ').some((word) => word.length > 1 && question.toLowerCase().includes(word.toLowerCase())),
      )?.[1] ??
      t(
        'Choose a help topic below. Messages and attachments stay on this device.',
        'برای راهنمایی یکی از موضوع‌های پایین را انتخاب کن. این گفتگو محلی است و به کارشناس ارسال نمی‌شود.',
      );
    up((x) => ({ ...x, help: [...(x.help ?? []), { text: question, attachment: image, answer }].slice(-12) }));
    open(false);
    setText('');
    setImage(undefined);
  };
  return (
    <View style={{ flex: 1, direction: dir, backgroundColor: 'white' }}>
      <View
        style={[
          center,
          {
            backgroundColor: '#3467df',
            paddingTop: top,
            paddingBottom: 16,
            borderBottomLeftRadius: 16,
            borderBottomRightRadius: 16,
            gap: 8,
          },
        ]}
      >
        <View style={[st.row, { justifyContent: 'space-between', width: '100%', paddingHorizontal: 12 }]}>
          <IconBtn n="trash" c="white" label="Clear" onPress={() => up((x) => ({ ...x, help: [] }))} />
          <Text
            style={{
              color: 'white',
              borderRadius: 22,
              paddingHorizontal: 18,
              paddingVertical: 8,
              borderWidth: 2,
              borderColor: '#1952ba',
            }}
          >
            {t('Help', 'راهنما')}
          </Text>
          <IconBtn n="close" label="Close" c="white" onPress={() => router.back()} />
        </View>
        <View
          style={[
            center,
            { width: 52, height: 52, borderRadius: 26, backgroundColor: 'black', borderColor: 'white', borderWidth: 2 },
          ]}
        >
          <Wordmark small />
        </View>
        <Text style={{ color: '#fff', fontWeight: '600' }}>{t('Poosha Help Chat', 'راهنمای پوشا')}</Text>
        <Text style={{ color: '#e4eeff', fontSize: 12 }}>
          {t('Automated · On this device', 'پاسخ خودکار · روی این دستگاه')}
        </Text>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1, padding: 16, gap: 12 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={{ gap: 8 }}>
          <View style={[st.row, { alignItems: 'flex-start' }]}>
            <View style={[center, { width: 34, height: 34, borderRadius: 20, backgroundColor: 'black' }]}>
              <Text style={{ color: 'white' }}>P</Text>
            </View>
            <Text
              style={{ flex: 1, fontSize: 13, lineHeight: 21, backgroundColor: C.panel, padding: 16, borderRadius: 12 }}
            >
              {t(
                'Hi there, this is the Poosha help chat. How can we help?\n\nChoose a topic or attach a screenshot. Your conversation stays on this device.',
                'سلام! چطور می‌توانم کمکت کنم؟ پیوست‌ها روی همین دستگاه می‌مانند.',
              )}
            </Text>
          </View>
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
        {menu && (
          <>
            {' '}
            <View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {choices.map(([k]) => (
                  <Chip key={k} label={k} onPress={() => send(k)} />
                ))}
              </ScrollView>
            </View>
          </>
        )}{' '}
        {image && (
          <View style={st.row}>
            <Image source={{ uri: image }} style={{ width: 60, height: 60 }} />
            <IconBtn label="حذف پیوست" n="close" onPress={() => setImage(undefined)} />
          </View>
        )}
        <View style={{ borderRadius: 18, borderWidth: 1, borderColor: '#ddd', padding: 5, marginBottom: 16 }}>
          {' '}
          <TextInput
            value={text}
            onChangeText={setText}
            style={[
              st.input,
              { height: 42, borderWidth: 0, textAlign: dir === 'rtl' ? 'right' : 'left', fontSize: 14 },
            ]}
            placeholder={t('Compose your message…', 'پیام تو…')}
            maxLength={700}
          />
          <View style={st.row}>
            <IconBtn n="help" label="Topics" onPress={() => open(!menu)} />
            <IconBtn
              n="image"
              label="پیوست"
              onPress={async () => {
                const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
                if (!r.canceled) setImage(await photoData(r.assets[0].uri, 420));
              }}
            />
            <View style={{ flex: 1 }} />{' '}
            <IconBtn
              n="send"
              label="Send"
              c={text.trim() || image ? C.ink : '#bbb'}
              onPress={() => {
                if (text.trim() || image) send(text);
              }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
