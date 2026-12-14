// Discover: recreate an inspiration photo from your own closet. Read on the phone by default; a server vision
// engine only with consent. Shop items are labelled sample data: no prices, never "exact".
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CATEGORIES, COLORS, colorLabel, saveLook, uid, type Category } from '@poosha/core';
import { addWish } from '@poosha/core/wish';
import { router } from 'expo-router';
import { matchCloset, noMatchText, parsePieces, piecesFromPhoto, recreate, shopMatches, type Piece } from '@poosha/core/inspo';
import type { Engine } from '@poosha/api-client';
import { FlatLay, Header } from '../../src/shell';
import { client, useStore } from '../../src/store';
import { decode, photoData } from '../../src/intake';
import { C, Chip, IconBtn, Pic, Pill, Screen, st } from '../../src/ui';

export default function Discover() {
  const { s, up, byId } = useStore();
  const [uri, setUri] = useState<string | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<number | null>(null);
  const [engines, setEngines] = useState<Engine[]>([]);
  const [engine, setEngine] = useState('device');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => { client.ai.engines().then((e) => setEngines(e.read)).catch(() => {}); }, []);
  const hosted = engines.find((e) => e.id === engine)?.hosted;
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled) return;
    const u = r.assets[0].uri; setUri(u); setBusy(true); setErr(''); setSaved(false); setEdit(null);
    try {
      setPieces(engine === 'device' ? piecesFromPhoto(await decode(u, 320)) : parsePieces(await client.ai.pieces(await photoData(u, 768), engine, consent)));
    } catch (e) { setErr(e instanceof Error ? e.message : 'خواندن عکس نشد'); setPieces([]); }
    setBusy(false);
  };
  const setP = (i: number, p: Partial<Piece>) => setPieces((x) => x.map((y, j) => (j === i ? { ...y, ...p, confidence: 1 } : y)));
  const matches = matchCloset(pieces, s.wardrobe), look = recreate(matches);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header />
      <Screen>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={[st.h1, { flex: 1 }]}>از الهام تا کمد</Text>
          <Pill small kind="outline" title="فروشگاه‌ها" onPress={() => router.push('/shops')} style={{ marginEnd: 6 }} />
          <Pill small kind="outline" title="جامعه" onPress={() => router.push('/community')} style={{ marginEnd: 6 }} />
          <Pill small kind="outline" title={`آرزوها${s.wishlist?.length ? ' · ' + s.wishlist.length.toLocaleString('fa') : ''}`} onPress={() => router.push('/wishlist')} /></View>
        <Text style={[st.muted, { textAlign: 'left' }]}>عکس یک استایل را بده؛ پوشا تکه‌هایش را حدس می‌زند و نزدیک‌ترین لباس‌های خودت را پیدا می‌کند.</Text>
        {engines.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          <Chip label="روی گوشی" on={engine === 'device'} onPress={() => setEngine('device')} />
          {engines.map((e) => <Chip key={e.id} label={e.label} on={engine === e.id} onPress={() => setEngine(e.id)} />)}
        </ScrollView>}
        {hosted && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} onPress={() => setConsent((v) => !v)} style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: C.ink, backgroundColor: consent ? C.ink : 'transparent' }} />
          <Text style={{ flex: 1, fontSize: 13, textAlign: 'left' }}>اجازه می‌دهم این عکس برای خواندن به سرویس بیرونی فرستاده شود.</Text>
        </Pressable>}
        <View style={{ marginTop: 12 }}><Pill title={uri ? 'عکس دیگر' : 'انتخاب عکس الهام'} disabled={busy || (hosted && !consent)} onPress={pick} /></View>
        {uri && <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Image source={{ uri }} style={{ width: 100, height: 150, borderRadius: 12 }} />
          <View style={{ flex: 1, gap: 6 }}>
            {busy ? <Text style={st.muted}>در حال خواندن…</Text> : <>
              <Text style={{ fontWeight: '600', fontSize: 13, textAlign: 'left' }}>تکه‌ها (برای درست کردن بزن)</Text>
              {pieces.map((p, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Chip label={`${CATEGORIES[p.category]} ${colorLabel(p.color)}`} on={edit === i} onPress={() => setEdit(edit === i ? null : i)} />
                  <IconBtn n="close" label="حذف تکه" size={30} onPress={() => { setPieces((x) => x.filter((_, j) => j !== i)); setEdit(null); }} />
                </View>))}
              <Text onPress={() => { setPieces((x) => [...x, { category: 'shoes', color: 'black', confidence: 1 }]); setEdit(pieces.length); }} style={{ textDecorationLine: 'underline', fontSize: 13, textAlign: 'left' }}>+ تکه</Text>
            </>}
          </View>
        </View>}
        {edit !== null && pieces[edit] && <View style={{ gap: 6, marginTop: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>{(Object.keys(CATEGORIES) as Category[]).map((k) => <Chip key={k} label={CATEGORIES[k]} on={pieces[edit].category === k} onPress={() => setP(edit, { category: k })} />)}</ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>{Object.keys(COLORS).map((k) => <Chip key={k} label={COLORS[k].label} on={pieces[edit].color === k} onPress={() => setP(edit, { color: k })} />)}</ScrollView>
        </View>}
        {err ? <Text style={{ color: C.warn, marginTop: 8, textAlign: 'left' }}>{err}</Text> : null}
        {!busy && pieces.length > 0 && <>
          <Text style={[st.h3, { marginTop: 16 }]}>از کمد خودت</Text>
          {look.ids.length ? <View style={{ backgroundColor: '#fff', padding: 12, gap: 8 }}>
            <FlatLay ids={look.ids} byId={byId} height={220} />
            {look.missing.length > 0 && <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>کم دارد: {look.missing.join('، ')}</Text>}
            <Pill small title={saved ? 'ذخیره شد' : 'ذخیره در لوک‌بوک'} disabled={saved} onPress={() => { up((x) => saveLook(x, { id: uid(), ids: look.ids, title: 'از روی الهام', reason: 'نزدیک‌ترین تکه‌های کمدت به عکس', occasion: 'daily', source: 'manual', createdAt: '' })); setSaved(true); }} />
          </View> : <Text style={st.muted}>هیچ تکه‌ای از این استایل در کمدت نیست.</Text>}
          {matches.map((m, i) => { const sh = shopMatches(m.piece); return (
            <View key={i} style={{ backgroundColor: '#fff', padding: 12, gap: 6, marginTop: 8 }}>
              <Text style={{ fontWeight: '600', textAlign: 'left' }}>{CATEGORIES[m.piece.category]} {colorLabel(m.piece.color)}</Text>
              {m.best ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Pic g={m.best} w={48} h={48} radius={8} /><Text style={{ flex: 1, textAlign: 'left' }}>{m.best.name} <Text style={{ color: C.muted, fontSize: 12 }}>· {m.quality === 'same' ? 'همان رنگ' : 'رنگ نزدیک'}</Text></Text></View>
                : <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>{noMatchText(m)}</Text>}
              {sh.length > 0 && <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>مشابه در فروشگاه نمونه (داده‌ی آزمایشی، بدون قیمت): {sh.map((x) => x.name).join('، ')}  <Text onPress={() => up((st0) => addWish(st0, { id: sh[0].id, name: sh[0].name, category: sh[0].category, color: sh[0].color, occasions: ['daily'], merchant: sh[0].merchant, sample: true }))} style={{ textDecorationLine: 'underline', color: C.ink }}>+ آرزوها</Text></Text>}
            </View>); })}
          <Text style={[st.muted, { fontSize: 12, marginTop: 8, textAlign: 'left' }]}>فروشگاه‌ها فقط با اجازه‌ی خودشان وصل می‌شوند؛ تا آن موقع پیشنهادهای خرید نمونه‌اند.</Text>
        </>}
      </Screen>
    </View>
  );
}
