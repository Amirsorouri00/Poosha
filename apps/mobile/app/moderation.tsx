// Moderator queue: posts the photo check flagged, posts waiting because the checker was off, and posts hidden by reports.
import { useCallback, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import type { Post } from '@poosha/core/social';
import { client } from '../src/store';
import { Bar, at } from '../src/social';
import { C, Pic, Pill } from '../src/ui';

export default function Moderation() {
  const [list, setList] = useState<(Post & { reports: string[] })[]>([]),
    [err, setErr] = useState('');
  const load = useCallback(
    () =>
      client.social
        .queue()
        .then((r) => setList(r.posts))
        .catch((e) => setErr((e as Error).message)),
    [],
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  const verdict = (id: string, v: 'ok' | 'hidden') =>
    client.social
      .verdict(id, v)
      .then(load)
      .catch((e) => Alert.alert((e as Error).message));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar title="صف بررسی" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
        {err ? <Text style={{ color: C.warn, textAlign: 'left' }}>{err}</Text> : null}
        {!list.length && !err && <Text style={{ color: C.muted, textAlign: 'left' }}>چیزی برای بررسی نیست.</Text>}
        {list.map((p) => (
          <View key={p.id} style={{ backgroundColor: '#fff', borderRadius: 16, padding: 12, gap: 8 }}>
            <Text style={{ fontWeight: '600', textAlign: 'left' }}>
              {p.look.title} · {at(p.by.handle)}
            </Text>
            <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
              {p.status === 'pending'
                ? 'بررسی خودکار انجام نشد (سرویس خاموش بود)'
                : p.reports.length
                  ? `${p.reports.length.toLocaleString('fa')} گزارش`
                  : 'بررسی خودکار علامت زد'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {p.look.pieces.map((g, i) => (
                <Pic key={i} g={{ ...g, image: g.image ?? undefined }} w={80} h={96} radius={10} />
              ))}
            </View>
            {p.caption ? <Text style={{ textAlign: 'left' }}>{p.caption}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small title="مشکلی ندارد" onPress={() => verdict(p.id, 'ok')} />
              <Pill small kind="outline" title="پنهان کن" onPress={() => verdict(p.id, 'hidden')} />
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
