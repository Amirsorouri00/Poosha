// Avatar on the phone: full-body photo kept on this phone, sent only to your own Poosha server (the laptop),
// which renders the look with the local CatVTON model. Renders are kept on the phone.
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { fa, today, uid } from '@poosha/core';
import { keepRenders, tryOnPlan, type Render } from '@poosha/core/avatar';
import { FlatLay } from '../src/shell';
import { API_URL, client, useStore } from '../src/store';
import { photoData } from '../src/intake';
import { C, IconBtn, Pill } from '../src/ui';

const PHOTO = 'poosha.avatar', RENDERS = 'poosha.renders';
const loadRenders = async (): Promise<Render[]> => { try { return JSON.parse((await AsyncStorage.getItem(RENDERS)) || '[]'); } catch { return []; } };

export default function Avatar() {
  const { byId, user } = useStore();
  const { ids: idsParam } = useLocalSearchParams<{ ids?: string }>();
  const ids = idsParam ? idsParam.split(',') : [];
  const [photo, setPhoto] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [health, setHealth] = useState('');
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [t, setT] = useState(0), [err, setErr] = useState('');
  const iv = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem(PHOTO).then(setPhoto);
    if (ids.length) loadRenders().then((r) => setImg(r.find((x) => x.lookIds.join() === ids.join())?.image ?? null));
    client.ai.tryonHealth().then((h) => setHealth(h.ready ? `پرو روی لپ‌تاپ آماده است (${h.device})` : 'سرویس پرو روی لپ‌تاپ روشن نیست')).catch(() => setHealth(`لپ‌تاپ (${API_URL}) در دسترس نیست؛ گوشی و لپ‌تاپ باید روی یک وای‌فای باشند.`));
    return () => clearInterval(iv.current);
  }, []);
  const plan = tryOnPlan(ids, byId);
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (r.canceled) return;
    const d = await photoData(r.assets[0].uri, 768); await AsyncStorage.setItem(PHOTO, d); setPhoto(d);
  };
  const run = async () => {
    setBusy(true); setErr(''); const t0 = Date.now(); iv.current = setInterval(() => setT(Math.round((Date.now() - t0) / 1000)), 1000);
    try {
      const r = await client.ai.tryon(photo!, plan.garments.map(({ image, kind }) => ({ image, kind })));
      setImg(r.image);
      await AsyncStorage.setItem(RENDERS, JSON.stringify(keepRenders(await loadRenders(), { id: uid(), lookIds: ids, image: r.image, at: today(), ms: r.ms })));
    } catch (e) { setErr(e instanceof Error ? e.message : 'پرو انجام نشد'); }
    clearInterval(iv.current); setBusy(false);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 }}>
        <IconBtn n="back" label="بازگشت" onPress={() => router.back()} /><Text style={{ fontSize: 16, fontWeight: '600' }}>{ids.length ? 'پرو روی آواتار' : 'آواتار'}</Text><View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 60 }}>
        <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>یک عکس تمام‌قد ایستاده با پس‌زمینه‌ی ساده. عکس روی همین گوشی می‌ماند و فقط به سرور خودت (لپ‌تاپ) فرستاده می‌شود. مدل پرو (CatVTON) فقط برای استفاده‌ی غیرتجاری است.</Text>
        {photo ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={{ uri: photo }} style={{ width: 70, height: 93, borderRadius: 10 }} />
          <Pill small kind="outline" title="حذف عکس و پروها" onPress={async () => { await AsyncStorage.multiRemove([PHOTO, RENDERS]); setPhoto(null); setImg(null); }} />
        </View> : <>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ok }} onPress={() => setOk((v) => !v)} style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: C.ink, backgroundColor: ok ? C.ink : 'transparent' }} />
            <Text style={{ flex: 1, fontSize: 13, textAlign: 'left' }}>می‌پذیرم عکسم برای پرو به سرور خودم فرستاده شود.</Text>
          </Pressable>
          <Pill title="انتخاب عکس تمام‌قد" disabled={!ok} onPress={pick} />
        </>}
        <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>{health}</Text>
        {ids.length > 0 && <>
          {img ? <Image source={{ uri: img }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 14 }} /> : <FlatLay ids={ids} byId={byId} height={220} />}
          {plan.skipped.length > 0 && <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>{plan.skipped.join(' · ')}</Text>}
          {!user ? <Text style={{ color: C.warn, textAlign: 'left' }}>برای پرو اول وارد حساب شو (نمایه).</Text>
            : !plan.garments.length ? <Text style={{ color: C.warn, textAlign: 'left' }}>این استایل تکه‌ای با عکس برای پرو ندارد.</Text>
            : <Pill title={busy ? `در حال پرو روی لپ‌تاپ… ${fa(t)} ثانیه` : img ? 'پرو دوباره' : 'پرو کن'} disabled={busy || !photo} onPress={run} />}
          {busy && <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>هر تکه حدود ۱ تا ۳ دقیقه روی لپ‌تاپ طول می‌کشد.</Text>}
          {err ? <Text style={{ color: C.warn, textAlign: 'left' }}>{err}</Text> : null}
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}
