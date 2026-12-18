import { useFrame } from '../src/frame';
import { confirmRemoval } from '../src/studio';
// Item page (v2): big product panel, brand, name, wear line, attributes, "style with this".
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { inventoryKind, OCCASIONS, SEASONS, colorLabel, fa, faDate, removeGarment } from '@poosha/core';
import type { ShopProduct } from '@poosha/core/shop';
import { useSimilar, similarPicked, type Match } from '../src/similar';
import { client, useStore } from '../src/store';
import { C, IconBtn, Pic, Pill } from '../src/ui';

export default function Item() {
  const { dir, t, top, kind } = useFrame();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, up } = useStore();
  const g = s.wardrobe.find((x) => x.id === id);
  const [shop, setShop] = useState<ShopProduct[]>([]);
  useEffect(() => {
    client.shops.products({ limit: 500 }).then((r) => setShop(r.products)).catch(() => {});
  }, []);
  const target = g?.image ? { key: photoKey(g.id, g.image), image: g.image } : null;
  const closetCands = useMemo(
    () => s.wardrobe.filter((x) => x.id !== id && x.image).slice(0, 80).map((x) => ({ key: photoKey(x.id, x.image!), image: x.image!, item: x })),
    [s.wardrobe, id],
  );
  // Real listings only (the sample catalogue has no photos), same category: similar, never claimed to be the same product.
  const shopCands = useMemo(
    () => shop.filter((p) => !p.sample && p.image && p.category === g?.category).slice(0, 40).map((p) => ({ key: `shop:${p.shop}:${p.id}`, image: p.image!, item: p })),
    [shop, g?.category],
  );
  // Same category: 60% alike is enough. Across categories only near-duplicates (80%): a piece saved under the wrong
  // category still finds its twin, while beige sandals no longer match a beige dress.
  const twinsAll = useSimilar(target, closetCands, 0.6);
  const twins = { ...twinsAll, matches: twinsAll.matches.filter((m) => m.item.category === g?.category || m.sim >= 0.8) };
  const alike = useSimilar(shopCands.length ? target : null, shopCands, 0.45);
  if (!g)
    return (
      <SafeAreaView style={{ padding: 24, gap: 12 }}>
        <Text>لباس پیدا نشد.</Text>
        <Pill title="بازگشت به کمد" onPress={() => router.replace('/closet')} />
      </SafeAreaView>
    );
  const cpw = g.price ? Math.round(g.price / Math.max(1, g.wearCount)) : 0;
  const rows: [string, string][] = [
    [t('Category', 'دسته'), kind(inventoryKind(g))],
    [t('Color', 'رنگ'), t(g.color, colorLabel(g.color))],
    [t('Season', 'فصل'), t(g.season, SEASONS[g.season])],
    [t('Occasion', 'مناسبت'), t(g.occasions.join(', '), g.occasions.map((o) => OCCASIONS[o].label).join('، '))],
  ];
  if (g.notes) rows.push(['یادداشت', g.notes]);
  if (g.price) rows.push(['قیمت خرید', `${fa(g.price.toLocaleString())} تومان`]);
  const del = () =>
    confirmRemoval('از کمد و استایل‌ها حذف شود؟', () => {
      router.back();
      up((x) => removeGarment(x, g.id));
    });
  return (
    <View style={{ flex: 1, direction: dir, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120, paddingTop: top + 58 }}>
        <Pic g={g} w="100%" h={440} />
        <View style={{ padding: 18 }}>
          {g.brand ? <Text style={{ fontSize: 12.5, fontWeight: '700', textAlign: 'left' }}>{g.brand}</Text> : null}
          <Text style={{ fontSize: 21, fontWeight: '600', textAlign: 'left' }}>{g.name}</Text>
          <Text style={{ fontSize: 12.5, color: C.muted, marginTop: 2, marginBottom: 8, textAlign: 'left' }}>
            {g.wearCount ? `${fa(g.wearCount)} بار پوشیده` : t('Never worn', 'هنوز نپوشیده')}
            {g.lastWorn ? ` · آخرین بار ${faDate(g.lastWorn, { day: 'numeric', month: 'long' })}` : ''}
            {cpw ? ` · ${fa(cpw.toLocaleString())} تومان هر بار` : ''}
          </Text>
          {rows.map(([a, b]) => (
            <View
              key={a}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: 11,
                borderBottomWidth: 1,
                borderBottomColor: C.line,
              }}
            >
              <Text style={{ color: C.muted }}>{a}</Text>
              <Text>{b}</Text>
            </View>
          ))}
          <Similar
            title={t('Similar in your closet', 'مشابه در کمدت')}
            res={twins}
            noPhoto={!g.image}
            render={(m: Match<(typeof s.wardrobe)[number]>) => (
              <Tile
                key={m.item.id}
                g={m.item}
                top={m.sim >= 0.9 ? 'شاید تکراری' : undefined}
                sub={`${fa(Math.round(m.sim * 100))}٪ شبیه`}
                onPress={() => {
                  similarPicked(twins.callId, 'closet', m.sim);
                  router.push({ pathname: '/item', params: { id: m.item.id } });
                }}
              />
            )}
          />
          {g.image && shopCands.length > 0 && (
            <Similar
              title={t('Similar in shops', 'مشابه در فروشگاه‌ها')}
              note="مشابه است، نه همان محصول؛ قیمت و موجودی را در سایت فروشگاه ببین."
              res={alike}
              render={(m: Match<ShopProduct>) => (
                <Tile
                  key={m.item.id}
                  g={{ image: m.item.image, name: m.item.title, category: m.item.category, color: m.item.color }}
                  top={m.item.shopLabel}
                  sub={m.item.priceFinal ? `${fa(m.item.priceFinal.toLocaleString())} تومان` : `${fa(Math.round(m.sim * 100))}٪ شبیه`}
                  onPress={() => {
                    similarPicked(alike.callId, 'shop', m.sim);
                    void Linking.openURL(m.item.url);
                  }}
                />
              )}
            />
          )}
          {g.sample ? (
            <Text style={{ color: C.muted, fontSize: 12, marginTop: 10, textAlign: 'left' }}>
              این یک لباس نمونه است.
            </Text>
          ) : null}
        </View>
      </ScrollView>
      <SafeAreaView
        edges={[]}
        style={{
          position: 'absolute',
          top,
          left: 12,
          right: 12,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <IconBtn n={dir === 'rtl' ? 'back' : 'left'} label="بازگشت" bg="#fff" onPress={() => router.back()} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <IconBtn
            n="dress"
            label="پرو"
            bg="#fff"
            onPress={() => router.push({ pathname: '/avatar', params: { ids: g.id } })}
          />
          <IconBtn
            n="heart"
            c={g.favorite ? C.accent : C.muted}
            label="محبوب"
            bg="#fff"
            onPress={() =>
              up((x) => ({
                ...x,
                wardrobe: x.wardrobe.map((a) => (a.id === id ? { ...a, favorite: !a.favorite } : a)),
              }))
            }
          />
          <IconBtn n="trash" label="حذف" bg="#fff" onPress={del} />
        </View>
      </SafeAreaView>
      <View style={{ position: 'absolute', bottom: 30, left: 16, right: 16, flexDirection: 'row', gap: 8 }}>
        <Pill
          title={t('Style this item', 'استایل با این')}
          icon="spark"
          style={{ flex: 1 }}
          onPress={() => router.navigate({ pathname: '/stylist', params: { lock: g.id } })}
        />
        <Pill
          title={t('Edit', 'ویرایش')}
          icon="pencil"
          kind="outline"
          onPress={() => router.push({ pathname: '/garment', params: { id: g.id } })}
        />
      </View>
    </View>
  );
}

/** Cache key for a photo: the garment and a fingerprint of its image, so a new photo gets a new vector. */
const photoKey = (id: string, image: string) => `g:${id}:${image.length}:${image.slice(-16)}`;

function Similar<T>({ title, note, res, noPhoto, render }: {
  title: string; note?: string; noPhoto?: boolean;
  res: { state: 'off' | 'working' | 'done'; matches: Match<T>[] };
  render: (m: Match<T>) => React.ReactNode;
}) {
  const msg = noPhoto
    ? 'برای پیدا کردن مشابه‌ها، این لباس عکس لازم دارد.'
    : res.state === 'off'
    ? 'مقایسه‌ی عکس‌ها الان ممکن نشد (مدل روی گوشی نیست، لپ‌تاپ پوشا پیدا نشد یا عکس‌ها باز نشدند).'
    : res.state === 'done' && !res.matches.length
    ? 'چیز مشابهی پیدا نشد.'
    : null;
  return (
    <View style={{ marginTop: 22, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 16, fontWeight: '600', textAlign: 'left', flex: 1 }}>{title}</Text>
        {res.state === 'working' && !noPhoto ? <ActivityIndicator size="small" color="#999" /> : null}
      </View>
      {msg ? <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>{msg}</Text> : null}
      {res.matches.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {res.matches.slice(0, 8).map(render)}
        </ScrollView>
      )}
      {note && res.matches.length > 0 ? <Text style={{ color: C.muted, fontSize: 11.5, textAlign: 'left' }}>{note}</Text> : null}
    </View>
  );
}

function Tile({ g, top, sub, onPress }: { g: Parameters<typeof Pic>[0]['g']; top?: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ width: 112, gap: 4 }} accessibilityRole="button" accessibilityLabel={g?.name}>
      <Pic g={g} w={112} h={140} radius={10} />
      {top ? <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: '600', textAlign: 'left' }}>{top}</Text> : null}
      <Text numberOfLines={1} style={{ fontSize: 11.5, color: C.muted, textAlign: 'left' }}>{sub}</Text>
    </Pressable>
  );
}
