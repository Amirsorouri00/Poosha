import { Grip, useFrame } from '../src/frame';
// Avatar on the phone: full-body photo kept on this phone, sent only to your own Poosha server (the laptop),
// which renders the look with the local CatVTON model. Renders are kept on the phone.
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../src/type';

import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { fa, today, uid } from '@poosha/core';
import { keepRenders, tryOnPlan, type Render } from '@poosha/core/avatar';
import { FlatLay } from '../src/shell';
import { API_URL, client, useStore } from '../src/store';
import { photoData } from '../src/intake';
import { Fitting } from '../src/fitting';
import { pieces } from '../src/studio';
import { C, IconBtn, Pill, Chip, st } from '../src/ui';

const loadRenders = async (RENDERS: string): Promise<Render[]> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(RENDERS)) || '[]');
  } catch {
    return [];
  }
};

export default function Avatar() {
  const { s, user } = useStore(),
    pool = pieces(s),
    byId = (id: string) => pool.find((g) => g.id === id);
  const PHOTO = 'poosha.avatar:' + (user?.id ?? 'guest'),
    RENDERS = 'poosha.renders:' + (user?.id ?? 'guest');
  const [mode, setMode] = useState<'compare' | 'flat' | 'render' | 'manual'>('compare'),
    [available, setAvailable] = useState(false);
  const [renders, setRenders] = useState<Render[]>([]);
  const { ids: idsParam } = useLocalSearchParams<{ ids?: string }>();
  const ids = idsParam ? idsParam.split(',') : [];
  const [photo, setPhoto] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [health, setHealth] = useState('');
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false),
    [t, setT] = useState(0),
    [err, setErr] = useState('');
  const iv = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem(PHOTO).then(setPhoto);
    loadRenders(RENDERS).then((r) => {
      setRenders(r);
      if (ids.length) setImg(r.find((x) => x.lookIds.join() === ids.join())?.image ?? null);
    });
    client.ai
      .tryonHealth()
      .then((h) => {
        setAvailable(h.ready);
        setHealth(h.ready ? `پرو روی لپ‌تاپ آماده است (${h.device})` : 'سرویس پرو روی لپ‌تاپ روشن نیست');
      })
      .catch(() => setHealth(`لپ‌تاپ (${API_URL}) در دسترس نیست؛ گوشی و لپ‌تاپ باید روی یک وای‌فای باشند.`));
    return () => clearInterval(iv.current);
  }, []);
  const images = pool
    .filter((g) => g.image && ids.includes(g.id))
    .sort((a, b) => Number(a.category === 'layer') - Number(b.category === 'layer'));
  const plan = tryOnPlan(ids, byId);
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (r.canceled) return;
    const d = await photoData(r.assets[0].uri, 768);
    await AsyncStorage.setItem(PHOTO, d);
    setPhoto(d);
  };
  const run = async () => {
    setBusy(true);
    setErr('');
    const t0 = Date.now();
    iv.current = setInterval(() => setT(Math.round((Date.now() - t0) / 1000)), 1000);
    try {
      const r = await client.ai.tryon(
        photo!,
        plan.garments.map(({ image, kind }) => ({ image, kind })),
      );
      setImg(r.image);
      setMode('render');
      await AsyncStorage.setItem(
        RENDERS,
        JSON.stringify(
          keepRenders(await loadRenders(RENDERS), { id: uid(), lookIds: ids, image: r.image, at: today(), ms: r.ms }),
        ),
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'پرو انجام نشد');
    }
    clearInterval(iv.current);
    setBusy(false);
  };
  const { dir, t: label, top } = useFrame();
  return (
    <View style={{ flex: 1, direction: dir, backgroundColor: '#aeaeae' }}>
      <Pressable onPress={() => router.back()} style={{ flex: 1, paddingTop: top, alignItems: 'center' }}>
        <View style={{ width: '65%' }}>{!!ids.length && <FlatLay ids={ids} byId={byId} height={270} />}</View>
      </Pressable>
      <View
        style={{
          height: mode === 'manual' ? '82%' : '61%',
          backgroundColor: 'white',
          borderTopLeftRadius: 40,
          borderTopRightRadius: 40,
        }}
      >
        <Grip />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, gap: 12, paddingBottom: 60 }}>
          <View style={[st.row, { justifyContent: 'space-between' }]}>
            <Text style={st.h3}>{label('Try on me', 'پرو روی من')}</Text>
            <IconBtn n="close" label="Close" onPress={() => router.back()} />
          </View>
          {!photo && (
            <Text style={st.muted}>
              {label(
                'Choose a standing photo against a plain background. Manual fitting stays on this device.',
                'یک عکس تمام‌قد ایستاده با پس‌زمینه ساده انتخاب کن. پرو دستی روی دستگاه می‌ماند.',
              )}
            </Text>
          )}
          {photo && mode === 'compare' && images.length > 0 && (
            <Pill title={label('Try on me', 'پرو روی من')} icon="me" onPress={() => setMode('manual')} />
          )}
          {photo ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={{ uri: photo }} style={{ width: 70, height: 93, borderRadius: 10 }} />
              <Pill
                small
                kind="outline"
                title={label('Remove photo and renders', 'حذف عکس و پروها')}
                disabled={busy}
                onPress={async () => {
                  await AsyncStorage.multiRemove([PHOTO, RENDERS]);
                  setPhoto(null);
                  setOk(false);
                  setRenders([]);
                  setMode('compare');
                  setImg(null);
                }}
              />
            </View>
          ) : (
            <Pill title={label('Choose a full-length photo', 'انتخاب عکس تمام‌قد')} onPress={pick} />
          )}
          {photo && !!ids.length && available && (
            <>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ok }}
                onPress={() => setOk((v) => !v)}
                style={{ flexDirection: 'row', gap: 8 }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 5,
                    borderWidth: 1.5,
                    borderColor: C.ink,
                    backgroundColor: ok ? C.ink : 'transparent',
                  }}
                />
                <Text style={{ flex: 1, fontSize: 13, textAlign: 'left' }}>
                  {label(
                    'Send my photo to my configured Poosha server for rendering. CatVTON is for noncommercial use only.',
                    'می‌پذیرم عکسم برای پرو به سرور خودم فرستاده شود. فقط برای استفاده غیرتجاری.',
                  )}
                </Text>
              </Pressable>
            </>
          )}
          <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
            {label(available ? 'Rendering available' : 'Generated fitting requires a connected model.', health)}
          </Text>
          {ids.length > 0 && (
            <>
              <View style={st.wrap}>
                {photo && images.length > 0 && (
                  <Chip
                    label={label('Manual try-on', 'پرو دستی')}
                    on={mode === 'manual'}
                    onPress={() => setMode('manual')}
                  />
                )}
                <Chip label={label('Compare', 'مقایسه')} on={mode === 'compare'} onPress={() => setMode('compare')} />
                <Chip label={label('Flat lay', 'چیدمان')} on={mode === 'flat'} onPress={() => setMode('flat')} />
                {img && (
                  <Chip label={label('Result', 'نتیجه پرو')} on={mode === 'render'} onPress={() => setMode('render')} />
                )}
              </View>
              {mode === 'manual' && photo && images.length ? (
                <Fitting items={images} photo={photo} />
              ) : mode === 'render' && img ? (
                <Image source={{ uri: img }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 18 }} />
              ) : (
                <View style={st.row}>
                  {mode === 'compare' && photo && (
                    <Image
                      resizeMode="contain"
                      source={{ uri: photo }}
                      style={{ flex: 1, height: 320, borderRadius: 14 }}
                    />
                  )}
                  <View style={{ flex: 1 }}>
                    <FlatLay ids={ids} byId={byId} height={320} />
                  </View>
                </View>
              )}
              {mode === 'compare' && (
                <Text style={st.muted}>
                  {label(
                    'Visual preview only. Size and fit may differ.',
                    'پیش‌نمایش کنار هم · اندازه و تن‌خور شبیه‌سازی نشده است.',
                  )}
                </Text>
              )}
              {available && plan.skipped.length > 0 && (
                <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>{plan.skipped.join(' · ')}</Text>
              )}
              {!user ? (
                <Text style={{ color: C.warn, textAlign: 'left' }}>
                  {label('Sign in for model-generated fitting.', 'برای پرو با مدل وارد حساب شو.')}
                </Text>
              ) : !plan.garments.length ? (
                <Text style={{ color: C.warn, textAlign: 'left' }}>این استایل تکه‌ای با عکس برای پرو ندارد.</Text>
              ) : (
                <Pill
                  title={busy ? `در حال پرو روی لپ‌تاپ… ${fa(t)} ثانیه` : img ? 'پرو دوباره' : 'پرو کن'}
                  disabled={busy || !photo || !ok || !available}
                  onPress={run}
                />
              )}
              {busy && (
                <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                  هر تکه حدود ۱ تا ۳ دقیقه روی لپ‌تاپ طول می‌کشد.
                </Text>
              )}
              {err ? <Text style={{ color: C.warn, textAlign: 'left' }}>{err}</Text> : null}
            </>
          )}
          {!ids.length && (
            <>
              <Pill title={label('Create a look', 'ساخت استایل برای پرو')} onPress={() => router.push('/studio')} />
              {!!renders.length && <Text style={st.h3}>پروهای ذخیره‌شده · {fa(renders.length)}</Text>}
              {renders.map((r) => (
                <Image
                  key={r.id}
                  source={{ uri: r.image }}
                  style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 16 }}
                />
              ))}
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}
