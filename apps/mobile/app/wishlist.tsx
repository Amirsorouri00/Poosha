// Wishlist on the phone: pieces you might buy, styled with your closet first. Prices only as typed; no alerts without a feed.
import { useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { openStudio, shareText } from '../src/studio';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  INVENTORY,
  inventoryKind,
  inventoryFields,
  inventoryKinds,
  COLORS,
  OCCASIONS,
  fa,
  uid,
  type InventoryKind,
  type Occasion,
} from '@poosha/core';
import { PRICE_ALERTS, addWish, asGarment, buyWish, fitWithCloset, parsePrice, removeWish } from '@poosha/core/wish';
import { FlatLay } from '../src/shell';
import { useStore } from '../src/store';
import { photoData } from '../src/intake';
import { C, Chip, IconBtn, Pic, Pill } from '../src/ui';

const input = { borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, textAlign: 'right' as const };

export default function WishlistPage() {
  return <Wishlist />;
}
export function Wishlist({ embedded = false }: { embedded?: boolean }) {
  const { id, add } = useLocalSearchParams<{ id?: string; add?: string }>();
  const [q, setQ] = useState(''),
    [category, setCategory] = useState(''),
    [sort, setSort] = useState(false),
    [confirm, ask] = useState(''),
    [brand, setBrand] = useState('');
  const [editing, setEditing] = useState('');
  const { s, up, byId } = useStore();
  const list = (s.wishlist ?? []).filter(
    (w) =>
      (!category || category === inventoryKind(w)) &&
      [w.name, w.brand, w.merchant, INVENTORY[inventoryKind(w)]].join(' ').toLowerCase().includes(q.toLowerCase()),
  );
  if (sort) list.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  const [open, setOpen] = useState<string | null>(id ?? null);
  const [adding, setAdding] = useState(add === '1');
  const [name, setName] = useState(''),
    [cat, setCat] = useState<InventoryKind>('top'),
    [color, setColor] = useState('black');
  const [occ, setOcc] = useState<Occasion[]>(['daily']),
    [price, setPrice] = useState(''),
    [url, setUrl] = useState(''),
    [image, setImage] = useState<string>();
  const w = s.wishlist?.find((x) => x.id === open),
    fit = w ? fitWithCloset(s.wardrobe, w) : null;
  const by = (id: string) => (w && id === 'wish:' + w.id ? asGarment(w) : byId(id));
  let okUrl = !url;
  try {
    okUrl ||= ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {}
  const reset = () => {
    setEditing('');
    setBrand('');
    ask('');
    setName('');
    setCat('top');
    setColor('black');
    setOcc(['daily']);
    setPrice('');
    setUrl('');
    setImage(undefined);
  };
  return (
    <SafeAreaView edges={embedded ? [] : ['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      {!embedded && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 8,
            backgroundColor: '#fff',
          }}
        >
          <IconBtn n="back" label="بازگشت" onPress={() => router.back()} />
          <Text style={{ fontSize: 16, fontWeight: '600' }}>آرزوها</Text>
          <View style={{ width: 40 }} />
        </View>
      )}
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 120 }}>
        <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>
          قبل از خرید ببین با کمدت چند استایل می‌سازد. {PRICE_ALERTS.why}
        </Text>
        <Pill
          title="افزودن به آرزوها"
          icon="plus"
          onPress={() => {
            reset();
            setAdding(true);
          }}
        />
        {s.recent?.length || s.viewed?.length ? (
          <Pill kind="outline" small title="تازه دیده‌شده‌ها" onPress={() => router.push('/shops?tab=recent')} />
        ) : null}
        {!!s.wishlist?.length && (
          <>
            <TextInput value={q} onChangeText={setQ} placeholder="جستجو در آرزوها" style={input} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Chip label="کمترین قیمت" on={sort} onPress={() => setSort(!sort)} />
              {Object.entries(INVENTORY).map(([k, v]) => (
                <Chip key={k} label={v} on={category === k} onPress={() => setCategory(category === k ? '' : k)} />
              ))}
            </ScrollView>
          </>
        )}
        {list.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {list.map((x) => (
              <Pressable
                key={x.id}
                onPress={() => {
                  ask('');
                  setOpen(x.id);
                  up((y) => ({ ...y, recent: [x.id, ...(y.recent ?? []).filter((a) => a !== x.id)].slice(0, 30) }));
                }}
                style={{ width: '48%', padding: 8, backgroundColor: '#fff', borderRadius: 16 }}
              >
                <Pic g={asGarment(x)} w="100%" h={152} />
                <Text numberOfLines={1} style={{ fontSize: 12, textAlign: 'center' }}>
                  {x.name}
                  {x.price ? ' · ' + fa(x.price.toLocaleString('en')) + ' تومان' : ''}
                </Text>
                <Pill small kind="outline" title="استایل" onPress={() => openStudio([asGarment(x).id])} />
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={{ color: C.muted, textAlign: 'left' }}>
            {s.wishlist?.length ? 'موردی پیدا نشد.' : 'اولین آرزویت را اضافه کن یا به کشف برو.'}
          </Text>
        )}
      </ScrollView>
      <Modal
        visible={adding || !!w}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setAdding(false);
          setOpen(null);
        }}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)' }}
          onPress={() => {
            setAdding(false);
            setOpen(null);
          }}
        />
        <View
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 18,
            paddingBottom: 40,
            maxHeight: '85%',
          }}
        >
          <ScrollView
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{ gap: 10 }}
            keyboardShouldPersistTaps="handled"
          >
            {adding ? (
              <>
                <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'left' }}>تکه‌ی آرزو</Text>
                <Pressable
                  onPress={async () => {
                    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
                    if (!r.canceled) setImage(await photoData(r.assets[0].uri, 512));
                  }}
                >
                  {image ? (
                    <Image source={{ uri: image }} style={{ width: 90, height: 90, borderRadius: 10 }} />
                  ) : (
                    <Text style={{ textDecorationLine: 'underline', textAlign: 'left' }}>عکس (اختیاری)</Text>
                  )}
                </Pressable>
                <TextInput value={name} onChangeText={setName} placeholder="نام" maxLength={60} style={input} />
                <TextInput value={brand} onChangeText={setBrand} placeholder="برند" style={input} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {inventoryKinds.map((k) => (
                    <Chip key={k} label={INVENTORY[k]} on={cat === k} onPress={() => setCat(k)} />
                  ))}
                </ScrollView>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {Object.keys(COLORS).map((k) => (
                    <Chip key={k} label={COLORS[k].label} on={color === k} onPress={() => setColor(k)} />
                  ))}
                </ScrollView>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
                  {(Object.keys(OCCASIONS) as Occasion[]).map((o) => (
                    <Chip
                      key={o}
                      label={OCCASIONS[o].label}
                      on={occ.includes(o)}
                      onPress={() => setOcc((x) => (x.includes(o) ? x.filter((y) => y !== o) : [...x, o]))}
                    />
                  ))}
                </View>
                <TextInput
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="number-pad"
                  placeholder="قیمت به تومان (اختیاری، خودت وارد کن)"
                  style={input}
                />
                <TextInput
                  value={url}
                  onChangeText={(t) => setUrl(t.trim())}
                  autoCapitalize="none"
                  keyboardType="url"
                  placeholder="https://… (اختیاری)"
                  style={[input, { textAlign: 'left' }]}
                />
                {!okUrl && (
                  <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>
                    نشانی معتبر با https:// وارد کن.
                  </Text>
                )}
                {url && s.wishlist?.some((x) => x.url === url && x.id !== editing) ? (
                  <Text style={{ color: C.warn }}>این لینک قبلاً ذخیره شده است.</Text>
                ) : null}
                <Pill
                  title="ذخیره"
                  disabled={
                    !okUrl ||
                    !occ.length ||
                    !name.trim() ||
                    (!!url && s.wishlist?.some((x) => x.url === url && x.id !== editing))
                  }
                  onPress={() => {
                    up((x) =>
                      addWish(editing ? removeWish(x, editing) : x, {
                        ...(editing ? w : {}),
                        id: editing || uid(),
                        brand,
                        name,
                        ...inventoryFields(cat),
                        color,
                        occasions: occ,
                        image,
                        price: parsePrice(price),
                        url: url || undefined,
                      }),
                    );
                    setAdding(false);
                    setOpen(null);
                    setQ('');
                    setCategory('');
                  }}
                />
              </>
            ) : w && fit ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Pic g={asGarment(w)} w={118} h={155} radius={8} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', textAlign: 'left' }}>
                      {w.name} {w.brand}
                    </Text>
                    <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                      {INVENTORY[inventoryKind(w)]}
                      {w.price
                        ? ` · ${fa(w.price.toLocaleString('en'))} تومان ${w.note ? '' : '(وارد شده توسط تو)'}`
                        : ''}
                      {w.merchant ? ` · ${w.merchant}` : ''}
                      {w.sample ? ' · فروشگاه نمونه' : ''}
                    </Text>
                    {w.note ? <Text style={{ color: C.muted, fontSize: 11, textAlign: 'left' }}>{w.note}</Text> : null}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Pill
                    small
                    title="استایل و پرو"
                    onPress={() => {
                      setOpen(null);
                      openStudio([asGarment(w).id]);
                    }}
                  />
                  <Pill
                    small
                    kind="outline"
                    title="هم‌رسانی"
                    onPress={() => shareText([w.name, w.url].filter(Boolean).join(' '))}
                  />
                  <Pill
                    small
                    kind="outline"
                    title="ویرایش"
                    onPress={() => {
                      setEditing(w.id);
                      setName(w.name);
                      setBrand(w.brand ?? '');
                      setCat(inventoryKind(w));
                      setColor(w.color);
                      setOcc(w.occasions);
                      setPrice(w.price?.toString() ?? '');
                      setUrl(w.url ?? '');
                      setImage(w.image);
                      setAdding(true);
                    }}
                  />
                </View>
                {w.url && (
                  <Text
                    onPress={() => Linking.openURL(w.url!)}
                    style={{ textDecorationLine: 'underline', textAlign: 'left' }}
                  >
                    صفحه‌ی محصول
                  </Text>
                )}
                <Text style={{ textAlign: 'left' }}>
                  {fit.looks.length
                    ? `با ${fa(fit.pairs)} تکه از کمدت، ${fa(fit.looks.length)} استایل می‌سازد.`
                    : 'با کمد فعلی‌ات استایل کاملی نمی‌سازد.'}
                </Text>
                {fit.similar.length > 0 && (
                  <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>
                    مشابهش را داری: {fit.similar.map((g) => g.name).join('، ')}
                  </Text>
                )}
                {fit.looks.map((l) => (
                  <View key={l.ids.join()} style={{ backgroundColor: C.bg, padding: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', textAlign: 'left' }}>{l.title}</Text>
                    <Pressable
                      onPress={() => {
                        setOpen(null);
                        openStudio(l.ids, { occasion: l.occasion });
                      }}
                    >
                      <FlatLay ids={l.ids} byId={by} height={180} />
                      <Text style={{ color: C.accent }}>شخصی‌سازی و پرو</Text>
                    </Pressable>
                  </View>
                ))}
                <Pill
                  kind="outline"
                  title="پرسش از استایلیست"
                  onPress={() => {
                    setOpen(null);
                    router.navigate({ pathname: '/stylist', params: { lock: asGarment(w).id } });
                  }}
                />
                <Pill
                  kind="outline"
                  title="مشابه‌ها در فروشگاه‌ها"
                  onPress={() => {
                    setOpen(null);
                    router.push('/shops?tab=all&category=' + w.category);
                  }}
                />
                {confirm ? (
                  <>
                    <Text>
                      {confirm === 'buy'
                        ? 'با تأیید، این لباس از آرزوها حذف و به کمد اضافه می‌شود.'
                        : 'از آرزوها حذف شود؟'}
                    </Text>
                    <Pill
                      title="تأیید"
                      onPress={() => {
                        up((x) => (confirm === 'buy' ? buyWish(x, w.id, uid()) : removeWish(x, w.id)));
                        ask('');
                        setOpen(null);
                      }}
                    />
                    <Pill kind="outline" title="انصراف" onPress={() => ask('')} />
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {!w.sample && (
                      <Pill
                        small
                        title="خریدم، به کمد ببر"
                        onPress={() => {
                          ask('buy');
                        }}
                      />
                    )}
                    <Pill
                      small
                      kind="outline"
                      title="حذف"
                      onPress={() => {
                        ask('remove');
                      }}
                    />
                  </View>
                )}
              </>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
