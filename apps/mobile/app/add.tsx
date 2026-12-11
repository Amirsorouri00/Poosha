// Dark "Add to closet" sheet (v2): several photos from the library, the camera, or manual entry.
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { fa } from '@poosha/core';
import { importFromLink, pending } from '../src/intake';
import { C, Icon, Pill, tap } from '../src/ui';

export default function Add() {
  const [uris, setUris] = useState<string[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fromLink = async () => {
    if (!url.trim() || busy) return;
    setBusy(true); setErr('');
    try {
      const { uri, seed } = await importFromLink(url);
      pending.uris = [uri]; pending.seeds = [seed];
      router.replace('/review');
    } catch (e) { setErr(e instanceof Error ? e.message : 'این لینک خوانده نشد.'); } finally { setBusy(false); }
  };
  const pick = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('دسترسی لازم است', 'از تنظیمات گوشی اجازه بده.');
    const r = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 60, quality: 0.8 });
    if (!r.canceled) setUris((u) => [...u, ...r.assets.map((a) => a.uri)].slice(0, 60));
  };
  const start = () => { pending.uris = uris; pending.seeds = undefined; router.replace('/review'); };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000066' }}>
      <Pressable style={{ flex: 1 }} onPress={() => router.back()} accessibilityLabel="بستن" />
      <View style={{ backgroundColor: C.sheet, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 14, paddingBottom: 34, maxHeight: '86%' }}>
        <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: '#ffffff40', alignSelf: 'center', marginBottom: 10 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ width: 36 }} /><Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>افزودن به کمد</Text>
          <Pressable accessibilityLabel="تأیید" disabled={!uris.length} onPress={start} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffffff2b', alignItems: 'center', justifyContent: 'center', opacity: uris.length ? 1 : 0.4 }}><Icon n="check" s={18} c="#fff" w={2} /></Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {([['image', 'عکس‌ها', () => pick(false)], ['camera', 'دوربین', () => pick(true)], ['link', 'لینک فروشگاه', () => setLinkOpen((o) => !o)], ['pencil', 'دستی', () => router.replace('/garment')]] as const).map(([i, l, f]) => (
            <Pressable key={l} onPress={() => { tap(); f(); }} style={{ flex: 1, alignItems: 'center', gap: 6, backgroundColor: '#ffffff14', borderRadius: 14, paddingVertical: 14 }}><Icon n={i} c="#fff" /><Text style={{ color: '#fff', fontSize: 12.5 }}>{l}</Text></Pressable>))}
        </View>
        {linkOpen && <View style={{ marginTop: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={url} onChangeText={setUrl} placeholder="https://…" placeholderTextColor="#ffffff66" autoCapitalize="none" autoCorrect={false} keyboardType="url" autoFocus returnKeyType="go" onSubmitEditing={fromLink}
              accessibilityLabel="لینک صفحه‌ی محصول" style={{ flex: 1, height: 46, borderRadius: 23, paddingHorizontal: 16, backgroundColor: '#ffffff1f', color: '#fff', textAlign: 'left', writingDirection: 'ltr' }} />
            <Pressable onPress={fromLink} disabled={busy || !url.trim()} accessibilityRole="button" style={{ height: 46, paddingHorizontal: 20, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: url.trim() ? 1 : 0.5 }}>
              {busy ? <ActivityIndicator color={C.ink} /> : <Text style={{ fontWeight: '600' }}>بخوان</Text>}
            </Pressable>
          </View>
          <Text style={{ color: err ? '#ffb4a8' : '#ffffffa6', fontSize: 12.5, textAlign: 'left' }}>{err || 'نام، برند و عکس را از خود صفحه‌ی محصول، روی همین گوشی، می‌خوانیم؛ قیمت و موجودی خوانده نمی‌شود. پیش از افزودن، همه را بررسی می‌کنی.'}</Text>
        </View>}
        {!linkOpen && <Text style={{ color: '#ffffffa6', fontSize: 12.5, marginVertical: 12, textAlign: 'left' }}>{uris.length ? `${fa(uris.length)} عکس انتخاب شده. پوشا روی همین گوشی پس‌زمینه را حذف می‌کند و دسته و رنگ را حدس می‌زند؛ عکسی جایی فرستاده نمی‌شود.` : 'هر لباس را جدا، روی یک سطح ساده، عکس بگیر. می‌توانی چند عکس را با هم انتخاب کنی.'}</Text>}
        {uris.length > 0 && <ScrollView style={{ maxHeight: 330 }}><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>
          {uris.map((u, i) => <Pressable key={u + i} onPress={() => setUris((x) => x.filter((_, j) => j !== i))} style={{ width: '32.8%', aspectRatio: 1 }}><Image source={{ uri: u }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
            <View style={{ position: 'absolute', top: 6, end: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: C.sel, alignItems: 'center', justifyContent: 'center' }}><Icon n="check" s={12} c="#fff" w={2.6} /></View></Pressable>)}
        </View></ScrollView>}
        {uris.length > 0 && <Pill kind="white" title={`پردازش ${fa(uris.length)} عکس`} onPress={start} style={{ marginTop: 14 }} />}
      </View>
    </KeyboardAvoidingView>
  );
}
