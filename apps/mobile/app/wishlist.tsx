// Wishlist on the phone: pieces you might buy, styled with your closet first. Prices only as typed; no alerts without a feed.
import { useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { CATEGORIES, COLORS, OCCASIONS, fa, uid, type Category, type Occasion } from '@poosha/core';
import { PRICE_ALERTS, addWish, asGarment, buyWish, fitWithCloset, parsePrice, removeWish } from '@poosha/core/wish';
import { FlatLay } from '../src/shell';
import { useStore } from '../src/store';
import { photoData } from '../src/intake';
import { C, Chip, IconBtn, Pic, Pill } from '../src/ui';

const input = { borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, textAlign: 'right' as const };

export default function WishlistPage() {
  const { s, up, byId } = useStore();
  const list = s.wishlist ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(''), [cat, setCat] = useState<Category>('top'), [color, setColor] = useState('black');
  const [occ, setOcc] = useState<Occasion[]>(['daily']), [price, setPrice] = useState(''), [url, setUrl] = useState(''), [image, setImage] = useState<string>();
  const w = list.find((x) => x.id === open), fit = w ? fitWithCloset(s.wardrobe, w) : null;
  const by = (id: string) => (w && id === 'wish:' + w.id ? asGarment(w) : byId(id));
  const okUrl = !url || /^https?:\/\//.test(url);
  const reset = () => { setName(''); setCat('top'); setColor('black'); setOcc(['daily']); setPrice(''); setUrl(''); setImage(undefined); };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, backgroundColor: '#fff' }}>
        <IconBtn n="back" label="بازگشت" onPress={() => router.back()} /><Text style={{ fontSize: 16, fontWeight: '600' }}>آرزوها</Text><View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
        <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>قبل از خرید ببین با کمدت چند استایل می‌سازد. {PRICE_ALERTS.why}</Text>
        <Pill title="+ تکه" onPress={() => { reset(); setAdding(true); }} />
        {list.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{list.map((x) => (
          <Pressable key={x.id} onPress={() => setOpen(x.id)} style={{ width: '31%' }}>
            <Pic g={asGarment(x)} w="100%" h={110} /><Text numberOfLines={1} style={{ fontSize: 12, textAlign: 'center' }}>{x.name}{x.sample ? ' · نمونه' : ''}</Text>
          </Pressable>))}</View> : <Text style={{ color: C.muted, textAlign: 'left' }}>هنوز خالی است. از «کشف» یا با «+ تکه» اضافه کن.</Text>}
      </ScrollView>
      <Modal visible={adding || !!w} transparent animationType="slide" onRequestClose={() => { setAdding(false); setOpen(null); }}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)' }} onPress={() => { setAdding(false); setOpen(null); }} />
        <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 40, maxHeight: '85%' }}>
          <ScrollView contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
            {adding ? <>
              <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'left' }}>تکه‌ی آرزو</Text>
              <Pressable onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 }); if (!r.canceled) setImage(await photoData(r.assets[0].uri, 512)); }}>
                {image ? <Image source={{ uri: image }} style={{ width: 90, height: 90, borderRadius: 10 }} /> : <Text style={{ textDecorationLine: 'underline', textAlign: 'left' }}>عکس (اختیاری)</Text>}
              </Pressable>
              <TextInput value={name} onChangeText={setName} placeholder="نام" maxLength={60} style={input} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>{(Object.keys(CATEGORIES) as Category[]).map((k) => <Chip key={k} label={CATEGORIES[k]} on={cat === k} onPress={() => setCat(k)} />)}</ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>{Object.keys(COLORS).map((k) => <Chip key={k} label={COLORS[k].label} on={color === k} onPress={() => setColor(k)} />)}</ScrollView>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>{(Object.keys(OCCASIONS) as Occasion[]).map((o) => <Chip key={o} label={OCCASIONS[o].label} on={occ.includes(o)} onPress={() => setOcc((x) => x.includes(o) ? x.filter((y) => y !== o) : [...x, o])} />)}</View>
              <TextInput value={price} onChangeText={setPrice} keyboardType="number-pad" placeholder="قیمت به تومان (اختیاری، خودت وارد کن)" style={input} />
              <TextInput value={url} onChangeText={(t) => setUrl(t.trim())} autoCapitalize="none" keyboardType="url" placeholder="https://… (اختیاری)" style={[input, { textAlign: 'left' }]} />
              {!okUrl && <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>لینک باید با https:// شروع شود.</Text>}
              <Pill title="ذخیره" disabled={!okUrl || !occ.length} onPress={() => { up((x) => addWish(x, { id: uid(), name, category: cat, color, occasions: occ, image, price: parsePrice(price), url: url || undefined })); setAdding(false); }} />
            </> : w && fit ? <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Pic g={asGarment(w)} w={56} h={56} radius={8} />
                <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', textAlign: 'left' }}>{w.name}</Text>
                  <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>{CATEGORIES[w.category]}{w.price ? ` · ${fa(w.price.toLocaleString('en'))} تومان ${w.note ? '' : '(وارد شده توسط تو)'}` : ''}{w.merchant ? ` · ${w.merchant}` : ''}{w.sample ? ' · فروشگاه نمونه' : ''}</Text>{w.note ? <Text style={{ color: C.muted, fontSize: 11, textAlign: 'left' }}>{w.note}</Text> : null}</View></View>
              {w.url && <Text onPress={() => Linking.openURL(w.url!)} style={{ textDecorationLine: 'underline', textAlign: 'left' }}>صفحه‌ی محصول</Text>}
              <Text style={{ textAlign: 'left' }}>{fit.looks.length ? `با ${fa(fit.pairs)} تکه از کمدت، ${fa(fit.looks.length)} استایل می‌سازد.` : 'با کمد فعلی‌ات استایل کاملی نمی‌سازد.'}</Text>
              {fit.similar.length > 0 && <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>مشابهش را داری: {fit.similar.map((g) => g.name).join('، ')}</Text>}
              {fit.looks.map((l) => <View key={l.ids.join()} style={{ backgroundColor: C.bg, padding: 8 }}><Text style={{ fontSize: 13, fontWeight: '600', textAlign: 'left' }}>{l.title}</Text><FlatLay ids={l.ids} byId={by} height={180} /></View>)}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {!w.sample && <Pill small title="خریدم، به کمد ببر" onPress={() => { up((x) => buyWish(x, w.id, uid())); setOpen(null); }} />}
                <Pill small kind="outline" title="حذف" onPress={() => { up((x) => removeWish(x, w.id)); setOpen(null); }} />
              </View>
            </> : null}
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
