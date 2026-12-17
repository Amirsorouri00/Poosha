import { Grip, center, useFrame } from '../src/frame';
import { useStore } from '../src/store';
import * as Media from 'expo-media-library/legacy';
// Intake starts with a source and hands a batch to review.
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '../src/type';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { fa } from '@poosha/core';
import { importFromLink, pending, scanVideo } from '../src/intake';
import { C, Icon, Pill, tap, st, Pic } from '../src/ui';

export default function Add() {
  const [uris, setUris] = useState<string[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [scan, setScan] = useState<{ done: number; total: number; stop: { stop: boolean } } | null>(null);
  const pickVideo = async (live = false) => {
    const perm = live
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('دسترسی لازم است', 'از تنظیمات گوشی اجازه بده.');
    const r = live
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ['videos'],
          cameraType: ImagePicker.CameraType.front,
          videoMaxDuration: 60,
        })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: 300 });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const stop = { stop: false };
    setScan({ done: 0, total: 1, stop });
    setErr('');
    setLinkOpen(false);
    try {
      const uris = await scanVideo(
        a.uri,
        a.duration ?? 60_000,
        (done, total) => setScan((s) => s && { ...s, done, total }),
        stop,
      );
      if (stop.stop) return;
      if (!uris.length)
        setErr(
          'در این ویدیو لباسی که کامل و واضح دیده شود پیدا نشد. هر لباس را یکی‌یکی، کامل در کادر و حدود دو ثانیه ثابت نگه دار.',
        );
      else {
        pending.multi = undefined;
        pending.uris = uris;
        pending.seeds = undefined;
        router.replace('/review');
      }
    } catch {
      setErr('این ویدیو باز نشد.');
    } finally {
      setScan(null);
    }
  };
  const fromLink = async () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    setErr('');
    try {
      const { uri, seed } = await importFromLink(url);
      pending.multi = undefined;
      pending.uris = [uri];
      pending.seeds = [seed];
      router.replace('/review');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'این لینک خوانده نشد.');
    } finally {
      setBusy(false);
    }
  };
  const pick = async (camera: boolean) => {
    const perm = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('دسترسی لازم است', 'از تنظیمات گوشی اجازه بده.');
    const r = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          selectionLimit: 60,
          quality: 0.8,
        });
    if (!r.canceled) setUris((u) => [...u, ...r.assets.map((a) => a.uri)].slice(0, 60));
  };
  const start = () => {
    pending.multi = undefined;
    pending.uris = uris;
    pending.seeds = undefined;
    router.replace('/review');
  };

  const { s } = useStore(),
    { t, dir } = useFrame(),
    [page, show] = useState(''),
    [assets, setAssets] = useState<Media.Asset[]>([]),
    [local, cache] = useState<Record<string, string>>({});
  const photos = async () => {
    show('photos');
    if (Platform.OS === 'web') return;
    try {
      const permission = await Media.requestPermissionsAsync(false, ['photo']);
      if (permission.granted)
        setAssets((await Media.getAssetsAsync({ first: 60, mediaType: 'photo', sortBy: ['creationTime'] })).assets);
    } catch {
      setAssets([]);
    }
  };
  const recent = s.wardrobe.filter((g) => g.image);
  const actions = [
    { label: t('Scan clothes', 'اسکن لباس‌ها'), icon: 'camera', go: () => show('scan') },
    { label: t('Pick from photos', 'انتخاب عکس‌ها'), icon: 'image', go: photos },
    {
      label: t('Search by brand', 'جستجوی برند'),
      icon: 'search',
      go: () => router.replace('/shops?tab=brands&intake=1'),
    },
    { label: t('Add from receipts', 'رسید خرید'), icon: 'receipt', go: () => router.replace('/receipt') },
  ];
  const other = [
    { label: t('Camera', 'دوربین'), icon: 'camera', go: () => pick(true) },
    { label: t('Live closet scan', 'اسکن با دوربین'), icon: 'video', go: () => pickVideo(true) },
    { label: t('Closet video', 'ویدیوی کمد'), icon: 'video', go: () => pickVideo() },
    {
      label: t('Multiple items in a photo', 'چند لباس در یک عکس'),
      icon: 'select',
      go: () => router.replace('/select'),
    },
    { label: t('Product link', 'لینک فروشگاه'), icon: 'link', go: () => setLinkOpen(!linkOpen) },
    { label: t('Closet concierge', 'همیار کمد'), icon: 'me', go: () => router.replace('/concierge') },
    { label: t('Add manually', 'دستی'), icon: 'pencil', go: () => router.replace('/garment') },
  ];
  const perform = (f: () => unknown) => {
    tap();
    Promise.resolve()
      .then(f)
      .catch(() => setErr(t('Check your photo or camera permissions.', 'دسترسی را بررسی کن.')));
  };
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1, direction: dir, justifyContent: 'flex-end', backgroundColor: '#0007' }}
    >
      <Pressable style={{ flex: 1 }} accessibilityLabel="Dismiss" onPress={() => (page ? show('') : router.back())} />
      <View
        style={{
          backgroundColor: C.sheet,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingBottom: 36,
          maxHeight: '92%',
          height: page === 'photos' ? '92%' : undefined,
        }}
      >
        <Grip />
        {!page ? (
          <View style={{ paddingHorizontal: 16, gap: 12, paddingBottom: 8 }}>
            {actions.slice(0, 3).map((a, i) => (
              <Pressable
                key={i}
                style={[
                  st.row,
                  { height: 104, backgroundColor: '#252525', borderRadius: 20, paddingHorizontal: 14, gap: 16 },
                ]}
                onPress={() => perform(a.go)}
              >
                <View style={{ width: 96, flexDirection: 'row', alignItems: 'center' }}>
                  {[0, 1].map((j) => (
                    <View
                      key={j}
                      style={[
                        center,
                        {
                          width: 54,
                          height: j ? 72 : 62,
                          marginStart: j ? -12 : 0,
                          borderRadius: 10,
                          backgroundColor: j ? '#ececec' : '#444',
                          borderWidth: 1,
                          borderColor: '#fff2',
                        },
                      ]}
                    >
                      {recent[i * 2 + j] ? (
                        <Pic g={recent[i * 2 + j]} w={50} h={58} bg="transparent" />
                      ) : (
                        <Icon n={j ? ['closet', 'image', 'bag'][i] : a.icon} s={28} c={j ? '#222' : '#ddd'} />
                      )}
                    </View>
                  ))}
                </View>
                <Text style={{ flex: 1, fontSize: 19, fontWeight: '400', color: 'white' }}>{a.label}</Text>
                <Icon n="right" s={15} c="#777" />
              </Pressable>
            ))}
            <View style={[st.row, { height: 46, justifyContent: 'space-between' }]}>
              <Text onPress={actions[3].go} style={{ color: '#aaa' }}>
                {actions[3].label}
              </Text>
              <Text
                accessibilityLabel="More options"
                onPress={() => show('scan')}
                style={{ color: '#ccc', padding: 10 }}
              >
                •••
              </Text>
            </View>
          </View>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            <View style={{ paddingHorizontal: 16 }}>
              {(page === 'photos' ? [actions[0], actions[2], actions[3]] : other).map((a, i) => (
                <Pressable
                  key={i}
                  disabled={!!scan || busy}
                  onPress={() => perform(a.go)}
                  style={[st.row, { height: 64, gap: 14 }]}
                >
                  <View style={[center, { width: 36, height: 36, borderRadius: 18, backgroundColor: '#282828' }]}>
                    <Icon n={a.icon} s={18} c="white" />
                  </View>
                  <Text style={{ fontSize: 16, color: 'white', flex: 1 }}>{a.label}</Text>
                  <Icon n="right" c="#999" s={14} />
                </Pressable>
              ))}
              <View style={[st.row, { height: 46 }]}>
                <Text style={{ color: 'white', flex: 1, fontSize: 16 }} onPress={() => perform(() => pick(false))}>
                  {t('Recents', 'اخیر')} ﹀
                </Text>
                {!!uris.length && (
                  <Pill small kind="white" title={t('Next', 'تأیید') + ' (' + uris.length + ')'} onPress={start} />
                )}
              </View>
              {linkOpen && (
                <View style={{ marginTop: 12, gap: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={url}
                      onChangeText={setUrl}
                      placeholder="https://…"
                      placeholderTextColor="#ffffff66"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      autoFocus
                      returnKeyType="go"
                      onSubmitEditing={fromLink}
                      accessibilityLabel="لینک صفحه‌ی محصول"
                      style={{
                        flex: 1,
                        height: 46,
                        borderRadius: 23,
                        paddingHorizontal: 16,
                        backgroundColor: '#ffffff1f',
                        color: '#fff',
                        textAlign: 'left',
                        writingDirection: 'ltr',
                      }}
                    />
                    <Pressable
                      onPress={fromLink}
                      disabled={busy || !url.trim()}
                      accessibilityRole="button"
                      style={{
                        height: 46,
                        paddingHorizontal: 20,
                        borderRadius: 23,
                        backgroundColor: '#fff',
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: url.trim() ? 1 : 0.5,
                      }}
                    >
                      {busy ? <ActivityIndicator color={C.ink} /> : <Text style={{ fontWeight: '600' }}>بخوان</Text>}
                    </Pressable>
                  </View>
                  <Text style={{ color: err ? '#ffb4a8' : '#ffffffa6', fontSize: 12.5, textAlign: 'left' }}>
                    {err ||
                      'نام، برند و عکس را از خود صفحه‌ی محصول، روی همین گوشی، می‌خوانیم؛ قیمت و موجودی خوانده نمی‌شود. پیش از افزودن، همه را بررسی می‌کنی.'}
                  </Text>
                </View>
              )}
              {scan && (
                <View style={{ marginTop: 12, gap: 8 }} accessibilityRole="progressbar">
                  <View style={{ height: 3, borderRadius: 2, backgroundColor: '#ffffff22', overflow: 'hidden' }}>
                    <View style={{ height: 3, width: `${(scan.done / scan.total) * 100}%`, backgroundColor: '#fff' }} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: '#ffffffa6', fontSize: 12.5 }}>
                      در حال بررسی ویدیو روی همین گوشی: {fa(scan.done)} از {fa(scan.total)} فریم
                    </Text>
                    <Pressable
                      onPress={() => {
                        scan.stop.stop = true;
                        setScan(null);
                      }}
                      style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: '#fff' }}
                    >
                      <Text style={{ fontWeight: '600' }}>توقف</Text>
                    </Pressable>
                  </View>
                </View>
              )}
              {!linkOpen && !scan && !!err && (
                <Text style={{ color: '#ffb4a8', fontSize: 12.5, marginTop: 12, textAlign: 'left' }}>{err}</Text>
              )}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>
              {page === 'photos' &&
                assets.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() =>
                      perform(async () => {
                        const info = await Media.getAssetInfoAsync(a);
                        const uri = info.localUri || a.uri;
                        cache((prev) => ({ ...prev, [a.id]: uri }));
                        setUris((x) => (x.includes(uri) ? x.filter((u) => u !== uri) : [...x, uri].slice(0, 60)));
                      })
                    }
                    style={{ width: '32.99%', aspectRatio: 1 }}
                  >
                    <Image source={{ uri: a.uri }} style={{ width: '100%', height: '100%' }} />
                    <View
                      style={{
                        position: 'absolute',
                        top: 7,
                        end: 7,
                        borderWidth: 2,
                        borderColor: 'white',
                        backgroundColor: uris.includes(local[a.id]) ? C.sel : '#0003',
                        width: 23,
                        height: 23,
                        borderRadius: 14,
                        ...center,
                      }}
                    >
                      {uris.includes(local[a.id]) && <Icon n="check" s={13} c="white" />}
                    </View>
                  </Pressable>
                ))}
            </View>
            <View style={{ padding: 16, gap: 12 }}>
              <Pill title={t('Choose photos', 'عکس‌ها')} kind="white" onPress={() => perform(() => pick(false))} />
              {uris.length > 0 && (
                <ScrollView style={{ maxHeight: 330 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>
                    {uris.map((u, i) => (
                      <Pressable
                        key={u + i}
                        onPress={() => setUris((x) => x.filter((_, j) => j !== i))}
                        style={{ width: '32.8%', aspectRatio: 1 }}
                      >
                        <Image source={{ uri: u }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                        <View
                          style={{
                            position: 'absolute',
                            top: 6,
                            end: 6,
                            width: 20,
                            height: 20,
                            borderRadius: 10,
                            backgroundColor: C.sel,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon n="check" s={12} c="#fff" w={2.6} />
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              )}
              {uris.length > 0 && (
                <Pill kind="white" title={`پردازش ${fa(uris.length)} عکس`} onPress={start} style={{ marginTop: 14 }} />
              )}
            </View>
          </ScrollView>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
