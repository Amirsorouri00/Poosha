// Shops and brands on the phone: picks for your closet, brands, and all products by style. Products come from shop
// pages robots.txt allows (via the Poosha server) or, without a server, from the labelled sample catalogue.
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CATEGORIES, fa, type Category } from '@poosha/core';
import { asWish, bookmark, brandsOf, isBookmarked, priceText, recommend, sampleProducts, sourceText, STYLES, type Brand, type ShopProduct } from '@poosha/core/shop';
import { asGarment, fitWithCloset } from '@poosha/core/wish';
import { client, useStore } from '../src/store';
import { FlatLay } from '../src/shell';
import { Bar } from '../src/social';
import { C, Chip, Pic, Pill } from '../src/ui';

type Tab = 'picks' | 'brands' | 'all';

export default function Shops() {
  const { s, up, byId } = useStore();
  const [tab, setTab] = useState<Tab>('picks');
  const [products, setProducts] = useState<ShopProduct[] | null>(null), [note, setNote] = useState('');
  const [brand, setBrand] = useState<Brand | null>(null), [style, setStyle] = useState<string>(), [cat, setCat] = useState<Category>(), [q, setQ] = useState('');
  const [open, setOpen] = useState<ShopProduct | null>(null);
  useEffect(() => {
    client.shops.products({ limit: 500 }).then((r) => {
      if (r.products.length) setProducts(r.products);
      else { setProducts(sampleProducts()); setNote('هنوز محصولی از فروشگاه‌ها جمع نشده؛ کاتالوگ نمونه نشان داده می‌شود.'); }
    }).catch(() => { setProducts(sampleProducts()); setNote('سرور پوشا در دسترس نیست؛ کاتالوگ نمونه نشان داده می‌شود.'); });
  }, []);
  const picks = useMemo(() => (products ? recommend(products, s.wardrobe, s.profile.styles ?? [], 15) : []), [products, s.wardrobe, s.profile.styles]);
  const brands = useMemo(() => (products ? brandsOf(products).filter((b) => b.slug !== 'none') : []), [products]);
  const list = (products ?? []).filter((p) => (!brand || (p.brandSlug === brand.slug && p.shop === brand.shop)) && (!style || p.styles.includes(style)) && (!cat || p.category === cat) && (!q || p.title.includes(q)));
  const fit = open ? fitWithCloset(s.wardrobe.filter((g) => !g.sample), { ...asWish(open), addedAt: '' }) : null;
  const by = (id: string) => (open && id === 'wish:' + asWish(open).id ? asGarment({ ...asWish(open), addedAt: '' }) : byId(id));

  const Tile = ({ p, why }: { p: ShopProduct; why?: string }) => (
    <Pressable onPress={() => setOpen(p)} style={{ width: why ? '100%' : '48%', backgroundColor: '#fff', borderRadius: 14, padding: 8, flexDirection: why ? 'row' : 'column', gap: 8 }}>
      <Pic g={{ ...p, name: p.title, image: p.image }} w={why ? 84 : '100%'} h={why ? 100 : 150} radius={10} bg="#fff" />
      <View style={{ flex: why ? 1 : undefined, gap: 2 }}>
        <Text numberOfLines={2} style={{ fontSize: 12.5, textAlign: 'left' }}>{p.title}</Text>
        <Text style={{ color: C.muted, fontSize: 11, textAlign: 'left' }}>{p.brand !== 'بدون برند' ? p.brand + ' · ' : ''}{p.shopLabel}</Text>
        {p.priceFinal ? <Text style={{ fontSize: 12, fontWeight: '600', textAlign: 'left' }}>{priceText(p)}</Text> : null}
        {why ? <Text style={{ color: C.muted, fontSize: 11.5, textAlign: 'left' }}>{why}</Text> : null}
        {isBookmarked(s, p) ? <Text style={{ color: C.accent, fontSize: 11, textAlign: 'left' }}>نشان شده برای خرید</Text> : null}
      </View>
    </Pressable>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar title={brand ? brand.name : 'فروشگاه‌ها و برندها'} />
      <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingTop: 8 }}>
        <Chip label="برای کمد تو" on={tab === 'picks' && !brand} onPress={() => { setTab('picks'); setBrand(null); }} />
        <Chip label="برندها" on={tab === 'brands' || !!brand} onPress={() => { setTab('brands'); setBrand(null); }} />
        <Chip label="همه" on={tab === 'all' && !brand} onPress={() => { setTab('all'); setBrand(null); }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {note ? <Text style={{ color: C.warn, fontSize: 12, textAlign: 'left' }}>{note}</Text> : null}
        {!products ? <ActivityIndicator /> : brand || tab === 'all' ? <>
          <TextInput value={q} onChangeText={setQ} placeholder="جستجو در نام محصول" style={{ backgroundColor: '#fff', borderRadius: 12, padding: 10, textAlign: 'right' }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>{STYLES.map((x) => <Chip key={x} label={x} on={style === x} onPress={() => setStyle(style === x ? undefined : x)} />)}</ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>{(Object.keys(CATEGORIES) as Category[]).map((k) => <Chip key={k} label={CATEGORIES[k]} on={cat === k} onPress={() => setCat(cat === k ? undefined : k)} />)}</ScrollView>
          <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>{fa(list.length)} محصول</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>{list.slice(0, 120).map((p) => <Tile key={p.shop + p.id} p={p} />)}</View>
        </> : tab === 'brands' ? <>
          <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>{fa(brands.length)} برند</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>{brands.map((b) => (
            <Pressable key={b.shop + b.slug} onPress={() => setBrand(b)} style={{ width: '48%', backgroundColor: '#fff', borderRadius: 14, padding: 8, gap: 4 }}>
              <Pic g={{ category: 'top', color: 'grey', image: b.image }} w="100%" h={110} radius={10} bg="#fff" />
              <Text numberOfLines={1} style={{ fontWeight: '600', textAlign: 'left' }}>{b.name}</Text>
              <Text style={{ color: C.muted, fontSize: 11, textAlign: 'left' }}>{fa(b.count)} محصول · {b.shopLabel}</Text>
            </Pressable>))}</View>
        </> : <>
          <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>محصول‌هایی که با لباس‌های خودت استایل کامل می‌سازند{s.profile.styles?.length ? ` و به سبک ${s.profile.styles.join('، ')} می‌خورند` : ''}. تکه‌هایی که مشابهش را داری کنار گذاشته شده‌اند.</Text>
          {picks.length ? picks.map((x) => <Tile key={x.product.shop + x.product.id} p={x.product} why={x.why} />)
            : <Text style={{ color: C.muted, textAlign: 'left' }}>با کمد فعلی‌ات پیشنهادی پیدا نشد. چند لباس واقعی به کمد اضافه کن.</Text>}
        </>}
      </ScrollView>
      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)' }} onPress={() => setOpen(null)} />
        {open && fit && <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 40, maxHeight: '85%' }}>
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Pic g={{ ...open, name: open.title, image: open.image }} w={110} h={132} radius={12} bg="#fff" />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontWeight: '700', textAlign: 'left' }}>{open.title}</Text>
                <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>{open.brand !== 'بدون برند' ? open.brand : ''}</Text>
                {open.priceFinal ? <Text style={{ fontWeight: '600', textAlign: 'left' }}>{priceText(open)}</Text> : null}
                <Text style={{ color: C.muted, fontSize: 11, textAlign: 'left' }}>{sourceText(open)}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{open.styles.map((x) => <View key={x} style={{ backgroundColor: C.bg, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}><Text style={{ fontSize: 12 }}>{x}</Text></View>)}</View>
            <Text style={{ textAlign: 'left' }}>{fit.looks.length ? `با ${fa(fit.pairs)} تکه از کمدت ${fa(fit.looks.length)} استایل می‌سازد.` : 'با کمد فعلی‌ات استایل کاملی نمی‌سازد.'}</Text>
            {fit.similar.length > 0 && <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>مشابهش را داری: {fit.similar.map((g) => g.name).join('، ')}</Text>}
            {fit.looks.map((l) => <View key={l.ids.join()} style={{ backgroundColor: C.bg, padding: 8, borderRadius: 12 }}><Text style={{ fontSize: 13, fontWeight: '600', textAlign: 'left' }}>{l.title}</Text><FlatLay ids={l.ids} byId={by} height={180} /></View>)}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill small title={isBookmarked(s, open) ? 'نشان شده' : 'نشان کردن برای خرید'} disabled={isBookmarked(s, open)} onPress={() => up((x) => bookmark(x, open))} />
              {open.url ? <Pill small kind="outline" title={`دیدن در ${open.shopLabel}`} onPress={() => Linking.openURL(open.url)} /> : null}
            </View>
            <Text style={{ color: C.muted, fontSize: 11.5, textAlign: 'left' }}>نشان‌شده‌ها در «کشف ← آرزوها» هستند.</Text>
          </ScrollView>
        </View>}
      </Modal>
    </SafeAreaView>
  );
}
