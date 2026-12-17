import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { CATEGORIES, fa, type Category, type Garment } from '@poosha/core';
import {
  asWish,
  bookmark,
  brandsOf,
  isBookmarked,
  priceText,
  recommend,
  sourceText,
  STYLES,
  type ShopProduct,
} from '@poosha/core/shop';
import { asGarment, fitWithCloset, removeWish } from '@poosha/core/wish';
import { client, useStore } from '../src/store';
import { FlatLay } from '../src/shell';
import { Bar } from '../src/social';
import { openStudio, shareText, toggle } from '../src/studio';
import { Text } from '../src/type';
import { C, Chip, IconBtn, Pic, Pill, st } from '../src/ui';

const modes = { all: 'محصولات', picks: 'برای تو', brands: 'برندها', recent: 'اخیر' };
type Tab = keyof typeof modes;
const key = (p: ShopProduct) => p.shop + ':' + p.id;
const brandId = (p: ShopProduct) => p.shop + ':' + p.brandSlug;

export default function Shops() {
  const { s, up, byId } = useStore(),
    p = useLocalSearchParams<{ tab?: Tab; q?: string; category?: Category }>();
  const [tab, setTab] = useState<Tab>(p.tab ?? 'all'),
    [products, setProducts] = useState<ShopProduct[]>([]),
    [loading, setLoading] = useState(true),
    [attempt, setAttempt] = useState(0);
  const [q, setQ] = useState(p.q ?? ''),
    [cat, setCat] = useState(p.category),
    [style, setStyle] = useState(''),
    [sale, setSale] = useState(false),
    [cheap, setCheap] = useState(false);
  const [brand, setBrand] = useState(''),
    [looks, setLooks] = useState(false),
    [open, setOpen] = useState<ShopProduct>(),
    [undo, setUndo] = useState('');
  const [limit, more] = useState(30);
  useEffect(() => {
    let active = true;
    setLoading(true);
    client.shops
      .products({ limit: 500 })
      .then((r) => {
        if (active) setProducts(r.products.filter((x) => x.available && !x.sample));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    const t = setTimeout(() => {
      if (active) setLoading(false);
    }, 5000);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [attempt]);
  const followed = s.profile.brands ?? [];
  const brands = useMemo(
    () =>
      brandsOf(products)
        .filter((b) => b.slug !== 'none')
        .sort(
          (a, b) => Number(followed.includes(b.shop + ':' + b.slug)) - Number(followed.includes(a.shop + ':' + a.slug)),
        ),
    [products, followed],
  );
  const picks = useMemo(
    () => (tab === 'picks' ? recommend(products, s.wardrobe, s.profile.styles, 24) : []),
    [tab, products, s.wardrobe, s.profile.styles],
  );
  const wished = (x: ShopProduct) => s.wishlist?.find((w) => w.id === asWish(x).id || (!!x.url && x.url === w.url));
  const recent = (s.viewed ?? []).flatMap((v) => products.filter((x) => key(v) === key(x)));
  const list = (tab === 'recent' ? recent : tab === 'picks' ? picks.map((a) => a.product) : products).filter(
    (x) =>
      (!brand || brandId(x) === brand) &&
      (!cat || x.category === cat) &&
      (!style || x.styles.includes(style)) &&
      (!sale || x.discount) &&
      [x.title, x.brand].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  );
  if (cheap) list.sort((a, b) => (a.priceFinal ?? Infinity) - (b.priceFinal ?? Infinity));
  const current = brands.find((b) => b.shop + ':' + b.slug === brand);
  function show(x: ShopProduct) {
    setOpen(x);
    setUndo('');
    up((y) => ({ ...y, viewed: [x, ...(y.viewed ?? []).filter((v) => key(v) !== key(x))].slice(0, 30) }));
  }
  function save(x: ShopProduct) {
    if (!isBookmarked(s, x)) {
      up((y) => bookmark(y, x));
      setUndo(asWish(x).id);
    }
  }
  function tryLook(x: ShopProduct, ids: string[] = []) {
    const wish = wished(x) ?? asWish(x);
    save(x);
    setOpen(undefined);
    openStudio(ids.length ? ids.map((id) => (id.startsWith('wish:') ? 'wish:' + wish.id : id)) : ['wish:' + wish.id]);
  }
  const preview = (x: ShopProduct) => {
    const w = { ...asWish(x), addedAt: x.collectedAt },
      g = asGarment(w);
    return { fit: fitWithCloset(s.wardrobe, w), by: (id: string): Garment | undefined => (id === g.id ? g : byId(id)) };
  };
  const selected = open ? preview(open) : undefined;
  const reset = () => {
    setCat(undefined);
    setStyle('');
    setCheap(false);
    setSale(false);
    setQ('');
    more(30);
  };
  const localRecent = (s.recent ?? []).flatMap((id) => s.wishlist?.filter((w) => w.id === id) ?? []);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar
        title={current?.name ?? 'فروشگاه‌ها'}
        right={<IconBtn n="heart" label="آرزوها" onPress={() => router.push('/wishlist')} />}
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {Object.entries(modes).map(([k, label]) => (
            <Chip
              key={k}
              label={label}
              on={!brand && tab === k}
              onPress={() => {
                setTab(k as Tab);
                setBrand('');
                setLooks(false);
                reset();
              }}
            />
          ))}
        </ScrollView>
        {current && (
          <>
            <View style={st.row}>
              <Text style={[st.h1, { flex: 1 }]}>{current.name}</Text>
              <Pill
                small
                kind={followed.includes(brand) ? 'outline' : 'black'}
                title={followed.includes(brand) ? 'دنبال می‌کنی' : 'دنبال کردن'}
                onPress={() =>
                  up((y) => ({ ...y, profile: { ...y.profile, brands: toggle(y.profile.brands ?? [], brand) } }))
                }
              />
            </View>
            <View style={st.row}>
              <Chip label="لباس‌ها" on={!looks} onPress={() => setLooks(false)} />
              <Chip label="استایل‌ها" on={looks} onPress={() => setLooks(true)} />
            </View>
            {looks && <Text style={st.muted}>پیش‌نمایش مجموعه با محصولات برند و لباس‌های کمد تو</Text>}
          </>
        )}
        {tab === 'recent' &&
          localRecent.map((w) => (
            <Pressable
              key={w.id}
              style={[st.row, st.card]}
              onPress={() => router.push({ pathname: '/wishlist', params: { id: w.id } })}
            >
              <Pic g={asGarment(w)} w={64} h={68} />
              <Text style={{ flex: 1 }}>{w.name}</Text>
              {!!w.price && <Text>{fa(w.price)} تومان</Text>}
            </Pressable>
          ))}
        {tab !== 'recent' && (
          <TextInput value={q} onChangeText={setQ} placeholder="جستجوی محصول یا برند" style={st.input} />
        )}
        {loading ? (
          <ActivityIndicator color={C.accent} />
        ) : !products.length ? (
          <View style={[st.card, { gap: 12 }]}>
            <Text style={st.h3}>کاتالوگ تازه در دسترس نیست</Text>
            <Text style={st.muted}>
              برای دیدن محصولات، سرور لپ‌تاپ و فهرست به‌روز فروشگاه لازم است. می‌توانی عکس و لینک یک محصول را به آرزوها
              اضافه کنی.
            </Text>
            <Pill title="برندها و استایل‌های خودم" onPress={() => router.push('/runway')} />
            <Pill title="افزودن به آرزوها" onPress={() => router.push('/wishlist?add=1')} />
            <Pill kind="outline" title="تلاش دوباره" onPress={() => setAttempt(attempt + 1)} />
          </View>
        ) : tab === 'brands' && !brand ? (
          <>
            {brands
              .filter((b) => b.name.toLowerCase().includes(q.toLowerCase()))
              .map((b) => (
                <Pressable
                  key={b.shop + ':' + b.slug}
                  style={[st.row, st.card, { marginVertical: 0 }]}
                  onPress={() => {
                    setBrand(b.shop + ':' + b.slug);
                    reset();
                  }}
                >
                  <Pic g={{ image: b.image, name: b.name }} w={80} h={80} radius={14} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.h3}>{b.name}</Text>
                    <Text style={st.muted}>
                      {b.shopLabel} · {fa(b.count)} محصول
                    </Text>
                  </View>
                  {followed.includes(b.shop + ':' + b.slug) && (
                    <IconBtn n="heart" label="دنبال شده" onPress={() => setBrand(b.shop + ':' + b.slug)} />
                  )}
                </Pressable>
              ))}
          </>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Chip label="تخفیف" on={sale} onPress={() => setSale(!sale)} />
              <Chip label="کمترین قیمت" on={cheap} onPress={() => setCheap(!cheap)} />
              {Object.entries(CATEGORIES).map(([k, l]) => (
                <Chip key={k} label={l} on={cat === k} onPress={() => setCat(cat === k ? undefined : (k as Category))} />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {STYLES.map((v) => (
                <Chip key={v} label={v} on={style === v} onPress={() => setStyle(style === v ? '' : v)} />
              ))}
            </ScrollView>
            {!list.length && (
              <Text style={st.muted}>{tab === 'picks' ? 'ترکیب کاملی با کمدت پیدا نشد.' : 'محصولی پیدا نشد.'}</Text>
            )}
            <View style={[st.wrap, { justifyContent: 'space-between', rowGap: 14 }]}>
              {list.slice(0, limit).map((x) => {
                const v = looks ? preview(x) : null,
                  look = v?.fit.looks[0];
                return (
                  <Pressable
                    key={key(x)}
                    onPress={() => show(x)}
                    style={{
                      width: looks ? '100%' : '48%',
                      backgroundColor: '#fff',
                      padding: 10,
                      borderRadius: 18,
                      gap: 5,
                    }}
                  >
                    {v && look ? (
                      <FlatLay ids={look.ids} byId={v.by} height={240} />
                    ) : (
                      <Pic g={{ ...x, name: x.title }} w="100%" h={166} radius={12} />
                    )}
                    <Text style={{ fontWeight: '700' }} numberOfLines={2}>
                      {x.title}
                    </Text>
                    <Text style={st.muted}>
                      {x.brand} · {x.shopLabel}
                    </Text>
                    {x.priceFinal ? <Text>{priceText(x)}</Text> : null}
                    {wished(x) && <Text style={{ color: C.accent }}>در آرزوها</Text>}
                    {tab === 'picks' && <Text style={st.muted}>{picks.find((a) => a.product === x)?.why}</Text>}
                    {looks && (
                      <Pill
                        small
                        title={look ? 'پرو و ویرایش' : 'ذخیره و ساخت استایل'}
                        onPress={() => tryLook(x, look?.ids)}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>
            {list.length > limit && <Pill kind="outline" title="بیشتر" onPress={() => more(limit + 30)} />}
          </>
        )}
      </ScrollView>
      <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(undefined)}>
        <Pressable style={{ flex: 1, backgroundColor: '#26182366' }} onPress={() => setOpen(undefined)} />
        {open && selected && (
          <View style={{ maxHeight: '87%', backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
            <ScrollView contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: 40 }}>
              <View style={st.row}>
                <IconBtn n="close" label="بستن" onPress={() => setOpen(undefined)} />
                <Text style={[st.h3, { flex: 1 }]}>{open.brand}</Text>
                <IconBtn n="send" label="اشتراک" onPress={() => shareText(open.title + ' ' + open.url)} />
              </View>
              <Pic g={{ ...open, name: open.title }} w="100%" h={255} radius={18} />
              <Text style={st.h3}>{open.title}</Text>
              <Text>{priceText(open)}</Text>
              <Text style={st.muted}>{sourceText(open)}</Text>
              <View style={st.row}>
                <Pill style={{ flex: 1 }} small title="خرید در فروشگاه" onPress={() => Linking.openURL(open.url)} />
                <Pill
                  kind="outline"
                  small
                  icon="heart"
                  title={wished(open) ? 'در آرزوها' : 'ذخیره'}
                  disabled={!!wished(open)}
                  onPress={() => save(open)}
                />
              </View>
              {undo && (
                <Pill
                  small
                  title="به آرزوها اضافه شد · بازگردانی"
                  onPress={() => {
                    up((x) => removeWish(x, undo));
                    setUndo('');
                  }}
                />
              )}
              <Pill title="ذخیره و پرو" onPress={() => tryLook(open)} />
              {selected.fit.similar.map((g) => (
                <Text key={g.id} style={{ color: C.warn }}>
                  مشابهش را داری · {g.name}
                </Text>
              ))}
              {selected.fit.looks.map((l) => (
                <Pressable key={l.id} onPress={() => tryLook(open, l.ids)} style={st.card}>
                  <Text>{l.title} · شخصی‌سازی</Text>
                  <FlatLay ids={l.ids} byId={selected.by} height={205} />
                </Pressable>
              ))}
              <Pill
                kind="outline"
                title="مشاهده و فیلتر مشابه‌ها"
                onPress={() => {
                  reset();
                  setCat(open.category);
                  setTab('all');
                  setBrand('');
                  setLooks(false);
                  setOpen(undefined);
                }}
              />
            </ScrollView>
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}
