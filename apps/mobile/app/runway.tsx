import { useMemo, useState } from 'react';
import { ScrollView, View, Pressable, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { fa, lookKey, styleRules, OCCASIONS, type Occasion } from '@poosha/core';
import { useStore } from '../src/store';
import { Text } from '../src/type';
import { Bar } from '../src/social';
import { FlatLay } from '../src/shell';
import { pieces, toggle, openStudio, shareText } from '../src/studio';
import { C, Chip, Pic, Pill, IconBtn, st } from '../src/ui';

export default function Runway() {
  const { s, up } = useStore(),
    all = useMemo(() => pieces(s), [s.wardrobe, s.wishlist]);
  const [brand, setBrand] = useState(''),
    [looks, setLooks] = useState(true),
    [q, setQ] = useState(''),
    [occasion, setOccasion] = useState<Occasion>('daily');
  const brands = Array.from(new Set(all.map((g) => g.brand?.trim()).filter((b): b is string => !!b)));
  const by = (id: string) => all.find((g) => g.id === id);
  const list = useMemo(
    () =>
      all.filter(
        (g) =>
          (!brand || g.brand?.trim() === brand) &&
          [g.brand, g.name].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
      ),
    [all, brand, q],
  );
  const followed = s.profile.brands ?? [],
    key = 'local:' + brand;
  const collection = useMemo(() => {
    if (!looks) return [];
    const seen = new Set<string>(),
      result: string[][] = [];
    for (const g of list) {
      const pool = g.id.startsWith('wish:') ? [...s.wardrobe, g] : s.wardrobe;
      const r = styleRules(pool, { occasion, locked: [g.id], excluded: [] }, 1, undefined, { taste: s.profile.taste });
      if (!r.ok) continue;
      const ids = r.looks[0].ids,
        k = lookKey(ids);
      if (!seen.has(k)) {
        seen.add(k);
        result.push(ids);
      }
      if (result.length >= 12) break;
    }
    return result;
  }, [list, looks, occasion, s.wardrobe, s.profile.taste]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar title="نمایش استایل" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 60 }}>
        <Text style={st.h1}>{brand || 'مجموعه شخصی'}</Text>
        <Text style={st.muted}>پیش‌نمایش با لباس‌ها و آرزوهای خودت · ترکیب‌های محلی، بدون کاتالوگ تبلیغاتی</Text>
        <TextInput value={q} onChangeText={setQ} placeholder="برند یا نام لباس" style={st.input} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Chip label="همه" on={!brand} onPress={() => setBrand('')} />
          {brands
            .sort((a, b) => Number(followed.includes('local:' + b)) - Number(followed.includes('local:' + a)))
            .map((b) => (
              <Chip key={b} label={b} on={brand === b} onPress={() => setBrand(b)} />
            ))}
        </ScrollView>
        {brand && (
          <Pill
            kind="outline"
            title={followed.includes(key) ? 'دنبال می‌کنی' : 'دنبال کردن برند'}
            icon="heart"
            onPress={() => up((x) => ({ ...x, profile: { ...x.profile, brands: toggle(x.profile.brands ?? [], key) } }))}
          />
        )}
        <View style={st.row}>
          <Chip label="استایل‌ها" on={looks} onPress={() => setLooks(true)} />
          <Chip label={'لباس‌ها · ' + fa(list.length)} on={!looks} onPress={() => setLooks(false)} />
        </View>
        {looks ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {Object.entries(OCCASIONS).map(([v, o]) => (
                <Chip key={v} label={o.label} on={occasion === v} onPress={() => setOccasion(v as Occasion)} />
              ))}
            </ScrollView>
            {collection.map((ids, i) => (
              <View key={lookKey(ids)} style={[st.card, { gap: 10 }]}>
                <View style={st.row}>
                  <Text style={[st.h3, { flex: 1 }]}>
                    {OCCASIONS[occasion].title} · {fa(i + 1)}
                  </Text>
                  <IconBtn n="send" label="اشتراک" onPress={() => shareText(ids.map((id) => by(id)?.name).join(' · '))} />
                </View>
                <FlatLay ids={ids} byId={by} height={275} />
                <ScrollView horizontal>
                  {ids.map((id) => (
                    <Chip
                      key={id}
                      label={by(id)!.name}
                      onPress={() =>
                        router.push({
                          pathname: id.startsWith('wish:') ? '/wishlist' : '/item',
                          params: { id: id.replace(/^wish:/, '') },
                        })
                      }
                    />
                  ))}
                </ScrollView>
                <Pill title="شخصی‌سازی و پرو" onPress={() => openStudio(ids, { occasion })} />
              </View>
            ))}
          </>
        ) : (
          <View style={st.wrap}>
            {list.map((g) => (
              <Pressable key={g.id} style={{ width: '48%' }} onPress={() => openStudio([g.id])}>
                <Pic g={g} w="100%" h={166} radius={14} />
                <Text>{g.name}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {(!list.length || (looks && !collection.length)) && (
          <>
            <Text style={st.muted}>برای ساخت ترکیب، لباس‌های بیشتری به کمد اضافه کن یا فیلترها را تغییر بده.</Text>
            <Pill title="افزودن لباس" onPress={() => router.push('/add')} />
            <Pill kind="outline" title="ساخت دستی" onPress={() => openStudio()} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
