import { View, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { faDate, today } from '@poosha/core';
import { openStudio } from '../src/studio';
import { useStore } from '../src/store';
import { Wordmark } from '../src/shell';
import { TitleBar, useFrame, center } from '../src/frame';
import { Text } from '../src/type';
import { Pic, st } from '../src/ui';
export default function Activity() {
  const { s } = useStore(),
    { dir, top, t } = useFrame();
  const messages = [
    ...s.plan
      .filter((p) => !p.worn && p.date >= today())
      .map((p) => ({
        title: p.title,
        date: p.date,
        go: () => openStudio(p.ids, { plan: p.id, date: p.date }),
        image: s.wardrobe.find((g) => g.id === p.ids[0])?.image,
      })),
    ...(s.bookings ?? []).map((b) => ({
      title: t('Closet concierge preview', 'پیش‌نمایش همیار کمد') + ' · ' + b.city,
      date: b.date,
      go: () => router.push('/concierge'),
      image: undefined,
    })),
    ...(s.wishlist ?? []).map((w) => ({
      title: t('You liked this ', 'اضافه به آرزوها · ') + [w.brand, w.name].filter(Boolean).join(' '),
      date: w.addedAt,
      go: () => router.push({ pathname: '/wishlist', params: { id: w.id } }),
      image: w.image,
    })),
    ...s.saved.map((l) => ({
      title: t('You saved ', 'ذخیره شد · ') + l.title,
      date: l.createdAt,
      go: () => openStudio(l.ids, { look: l.id }),
      image: s.wardrobe.find((g) => g.id === l.ids[0])?.image,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <View style={{ flex: 1, paddingTop: top, direction: dir }}>
      <TitleBar title={t('Notifications', 'اعلان‌ها')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24 }}>
        {messages.map((x, i) => (
          <Pressable key={i} style={[st.row, { height: 95, gap: 12 }]} onPress={x.go}>
            <View style={[center, { width: 56, height: 56, backgroundColor: 'black', borderRadius: 28 }]}>
              <Wordmark small />
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Text numberOfLines={2}>{x.title}</Text>
              <Text style={{ fontSize: 12, color: '#888' }}>
                {x.date === today() ? t('Today', 'امروز') : t(x.date, faDate(x.date))}
              </Text>
            </View>
            {x.image && <Pic g={{ image: x.image }} w={56} h={76} bg="white" />}
          </Pressable>
        ))}
        {!messages.length && (
          <Text style={{ textAlign: 'center', color: '#777', marginTop: 100 }}>
            {t('No notifications yet', 'فعلاً خبری نیست.')}
          </Text>
        )}
        <Text style={{ color: '#888', textAlign: 'center', marginTop: 52 }} onPress={() => router.push('/me')}>
          {t('Reminder settings', 'تنظیمات یادآورها')}
        </Text>
      </ScrollView>
    </View>
  );
}
