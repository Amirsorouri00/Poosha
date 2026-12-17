// Share a saved look (?look=id, optional &restyleOf=postId). Nothing is shared until this is confirmed.
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { lookToSnap } from '@poosha/core/social';
import { client, useStore } from '../src/store';
import { Bar } from '../src/social';
import { C, Chip, Pic, Pill } from '../src/ui';

const input = { backgroundColor: '#fff', borderRadius: 12, padding: 12, textAlign: 'right' as const };

export default function SharePage() {
  const { look: lookId, restyleOf } = useLocalSearchParams<{ look: string; restyleOf?: string }>();
  const { s, user, byId } = useStore();
  const look = s.saved.find((l) => l.id === lookId);
  const [caption, setCaption] = useState(''),
    [place, setPlace] = useState(''),
    [photos, setPhotos] = useState(true);
  const [audience, setAudience] = useState<'followers' | 'public'>('followers'),
    [isPublic, setIsPublic] = useState(false),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (user)
      client.social
        .me()
        .then((m) => setIsPublic(m.public))
        .catch(() => {});
  }, [user]);
  const map = new Map(s.wardrobe.map((g) => [g.id, g]));
  const snap = look ? lookToSnap(look, map, photos) : null;

  if (!user)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <Bar title="هم‌رسانی" />
        <View style={{ padding: 20, gap: 10 }}>
          <Text style={{ textAlign: 'left' }}>برای هم‌رسانی وارد شو.</Text>
          <Pill title="ورود / ثبت‌نام" onPress={() => router.push('/sign-in')} />
        </View>
      </SafeAreaView>
    );
  if (!look || !snap)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <Bar title="هم‌رسانی" />
        <Text style={{ padding: 20, textAlign: 'left' }}>
          این لوک تکه‌ی واقعی از کمدت ندارد؛ لباس‌های نمونه هم‌رسانی نمی‌شوند.
        </Text>
      </SafeAreaView>
    );
  const share = async () => {
    setBusy(true);
    try {
      const p = await client.social.share(snap, { caption, place, audience, restyleOf });
      router.replace({ pathname: '/post', params: { id: p.id } });
    } catch (e) {
      Alert.alert((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar title="هم‌رسانی لوک" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontWeight: '700', fontSize: 17, textAlign: 'left' }}>{look.title}</Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {look.ids
            .map((id) => byId(id))
            .filter(Boolean)
            .map((g) => (
              <Pic key={g!.id} g={photos ? g : { ...g, image: undefined }} w={70} h={84} radius={10} />
            ))}
        </View>
        <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
          فقط این تکه‌ها (نام، دسته، رنگ{photos ? ' و عکسشان' : ''}) فرستاده می‌شود. بقیه‌ی کمد، آواتار و عکس‌های پرو
          هم‌رسانی نمی‌شوند.
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, textAlign: 'left' }}>با عکس لباس‌ها</Text>
          <Switch value={photos} onValueChange={setPhotos} />
        </View>
        <TextInput
          value={caption}
          onChangeText={setCaption}
          maxLength={300}
          multiline
          placeholder="توضیح (اختیاری)"
          style={input}
        />
        <TextInput
          value={place}
          onChangeText={setPlace}
          maxLength={60}
          placeholder="کجا؟ مثلاً تهران (اختیاری)"
          style={input}
        />
        <Text style={{ fontWeight: '600', textAlign: 'left' }}>چه کسانی ببینند؟</Text>
        <View style={{ flexDirection: 'row' }}>
          <Chip label="دنبال‌کننده‌ها" on={audience === 'followers'} onPress={() => setAudience('followers')} />
          {isPublic && <Chip label="همه (عمومی)" on={audience === 'public'} onPress={() => setAudience('public')} />}
        </View>
        {!isPublic && (
          <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
            پروفایلت خصوصی است، پس فقط دنبال‌کننده‌های تأییدشده می‌بینند. برای «عمومی» و حضور در برترین‌های هفته، پروفایل
            را در جامعه عمومی کن.
          </Text>
        )}
        <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
          عکس‌ها اول روی سرور پوشا بررسی خودکار می‌شوند؛ تا آن موقع فقط خودت می‌بینی.
        </Text>
        <Pill title={busy ? 'در حال هم‌رسانی…' : 'هم‌رسانی'} disabled={busy} onPress={share} />
      </ScrollView>
    </SafeAreaView>
  );
}
