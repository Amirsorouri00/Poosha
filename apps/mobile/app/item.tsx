import { useFrame } from '../src/frame';
import { confirmRemoval } from '../src/studio';
// Item page (v2): big product panel, brand, name, wear line, attributes, "style with this".
import { ScrollView, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { inventoryKind, OCCASIONS, SEASONS, colorLabel, fa, faDate, removeGarment } from '@poosha/core';
import { useStore } from '../src/store';
import { C, IconBtn, Pic, Pill } from '../src/ui';

export default function Item() {
  const { dir, t, top, kind } = useFrame();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, up } = useStore();
  const g = s.wardrobe.find((x) => x.id === id);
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
