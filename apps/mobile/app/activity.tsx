import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { faDate, today } from '@poosha/core';
import { Bar } from '../src/social';
import { Row, openStudio } from '../src/studio';
import { useStore } from '../src/store';
import { Text } from '../src/type';
import { Screen, st } from '../src/ui';

export default function Activity() {
  const { s } = useStore(),
    upcoming = s.plan.filter((p) => !p.worn && p.date >= today());
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Bar title="اعلان‌ها و فعالیت‌ها" />
      <Screen>
        <View style={{ gap: 10 }}>
          {!upcoming.length && !s.wishlist?.length && !s.saved.length && !s.bookings?.length && (
            <Text style={st.muted}>فعلاً خبری نیست. استایل‌های برنامه‌ریزی‌شده و آرزوهای تازه را اینجا می‌بینی.</Text>
          )}
          {upcoming.slice(0, 10).map((p) => (
            <Row
              key={p.id}
              title={p.title}
              icon="cal"
              body={faDate(p.date)}
              onPress={() => openStudio(p.ids, { plan: p.id, date: p.date })}
            />
          ))}
          {s.bookings?.map((b) => (
            <Row
              key={b.date}
              title={'همیار کمد · ' + b.city}
              icon="me"
              body={'پیش‌نمایش · ' + faDate(b.date)}
              onPress={() => router.push('/concierge')}
            />
          ))}
          {s.wishlist?.slice(0, 15).map((w) => (
            <Row
              key={w.id}
              title={w.name}
              icon="heart"
              body={'به آرزوها اضافه شد · ' + faDate(w.addedAt)}
              onPress={() => router.push({ pathname: '/wishlist', params: { id: w.id } })}
            />
          ))}
          {s.saved.slice(0, 10).map((l) => (
            <Row
              key={l.id}
              title={l.title}
              body={'در دفتر من · ' + faDate(l.createdAt)}
              icon="bookmark"
              onPress={() => openStudio(l.ids, { look: l.id })}
            />
          ))}
          <Row title="تنظیمات یادآورها" icon="bell" onPress={() => router.push('/me')} />
        </View>
      </Screen>
    </SafeAreaView>
  );
}
