// Today (v3): today's look from the user's own closet as a product flat-lay with quick actions.
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { CATEGORIES, OCCASIONS, colorLabel, fa, markWorn, planLook, saveLook, styleRules, today, unsaveLook, type Look, type Occasion } from '@poosha/core';
import { FlatLay, Header } from '../../src/shell';
import { useStore } from '../../src/store';
import { C, Icon, Pic, Pill, tap } from '../../src/ui';

const key = (ids: string[]) => [...ids].sort().join('|');
const Circle = ({ n, label, on, onPress, text }: { n?: string; label: string; on?: boolean; onPress: () => void; text?: string }) => (
  <Pressable accessibilityLabel={label} onPress={() => { tap(); onPress(); }} style={{ height: 54, minWidth: 54, paddingHorizontal: text ? 22 : 0, borderRadius: 27, backgroundColor: on ? C.ink : C.soft, alignItems: 'center', justifyContent: 'center' }}>
    {text ? <Text style={{ fontSize: 15 }}>{text}</Text> : <Icon n={n!} s={20} c={on ? '#fff' : C.ink} />}
  </Pressable>
);

export default function Today() {
  const { s, up, byId } = useStore();
  const [occ, setOcc] = useState<Occasion>(() => (new Date().getDay() === 5 ? 'cafe' : 'work'));
  const [v, setV] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const [sheet, setSheet] = useState<'details' | 'occ' | null>(null);
  const planned = s.plan.find((p) => p.date === today());
  const res = useMemo(() => styleRules(s.wardrobe, { occasion: occ, locked: [], excluded: [] }, 4), [s.wardrobe, occ]);
  const looks = res.ok ? res.looks.filter((l) => !hidden.includes(key(l.ids))) : [];
  const look: Look | null = planned ? { id: planned.id, ids: planned.ids, title: planned.title, occasion: occ, source: 'manual', createdAt: today() } : looks.length ? looks[v % looks.length] : null;
  const saved = !!look && s.saved.some((l) => key(l.ids) === key(look.ids));
  const isPlanned = !!look && !!planned && key(planned.ids) === key(look.ids);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130 }}>
        <View style={{ backgroundColor: '#fff', padding: 18, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 18 }}>
          <Text style={{ fontSize: 15.5 }}>استایل‌های امروز</Text><Text style={{ fontSize: 14, color: C.muted }}>از کمد خودت</Text>
        </View>
        {look ? <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
            <Text style={{ fontSize: 24, fontWeight: '600' }}>{look.title}</Text><Text style={{ fontSize: 13.5, color: C.muted }}>{planned ? 'برنامه‌ی امروز' : OCCASIONS[occ].label}</Text>
          </View>
          <View style={{ backgroundColor: '#fff', padding: 12 }}>
            <FlatLay ids={look.ids} byId={byId} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
              {!planned && <Circle n="down" label="نپسندیدم" onPress={() => setHidden((h) => [...h, key(look.ids)])} />}
              <View style={{ flex: 1 }} />
              <Circle text="جزئیات" label="جزئیات" onPress={() => setSheet('details')} />
              <Circle n="cal" label="برای امروز" on={isPlanned} onPress={() => !isPlanned && up((x) => planLook(x, today(), look.ids, look.title))} />
              <Circle n="bookmark" label="ذخیره در لوک‌بوک" on={saved} onPress={() => up((x) => saved ? unsaveLook(x, x.saved.find((l) => key(l.ids) === key(look.ids))!.id) : saveLook(x, look))} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
            {!planned && looks.length > 1 && <Pressable onPress={() => { tap(); setV((x) => x + 1); }} style={{ height: 54, paddingHorizontal: 24, borderRadius: 27, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon n="swap" s={20} /><Text style={{ fontSize: 15 }}>استایل دیگر</Text></Pressable>}
            <View style={{ flex: 1 }} />
            <Text onPress={() => (planned ? router.navigate('/stylist') : setSheet('occ'))} style={{ fontSize: 15, color: '#444', textDecorationLine: 'underline' }}>برای یک موقعیت خاص</Text>
          </View>
          {!planned && looks.length > 1 && <>
            <Text style={{ fontSize: 17, fontWeight: '700', marginTop: 24, marginBottom: 10, textAlign: 'left' }}>پیشنهادهای دیگر</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {looks.map((l, i) => i === v % looks.length ? null : (
                <Pressable key={l.id} onPress={() => setV(i)} style={{ width: '48%', backgroundColor: '#fff', padding: 8 }}>
                  <FlatLay ids={l.ids} byId={byId} height={180} /><Text style={{ fontSize: 13, fontWeight: '600', marginTop: 4, textAlign: 'left' }}>{l.title}</Text>
                </Pressable>))}
            </View>
          </>}
        </> : (
          <View style={{ backgroundColor: '#fff', padding: 36, alignItems: 'center', gap: 12 }}>
            <Text style={{ color: C.muted, textAlign: 'center' }}>{!res.ok ? res.reason : 'برای امروز ترکیبی نماند.'}</Text>
            <Pill title={res.ok ? 'نمایش دوباره' : 'افزودن لباس'} onPress={() => (res.ok ? setHidden([]) : router.push('/add'))} />
          </View>
        )}
      </ScrollView>
      <Modal visible={!!sheet} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: '#00000055' }} onPress={() => setSheet(null)} />
        <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 36 }}>
          {sheet === 'details' && look && <>
            <Text style={{ fontSize: 19, fontWeight: '700', textAlign: 'left', marginBottom: 6 }}>{look.title}</Text>
            {look.ids.map((id) => { const g = byId(id); return g ? (
              <View key={id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
                <Pic g={g} w={56} h={66} bg={C.soft} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '600', textAlign: 'left' }}>{g.name}</Text><Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>{CATEGORIES[g.category]} · {colorLabel(g.color)}{g.wearCount ? ` · ${fa(g.wearCount)} بار پوشیده` : ''}</Text></View>
              </View>) : null; })}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <Pill title="امروز پوشیدمش" style={{ flex: 1 }} onPress={() => { up((x) => markWorn(x, look.ids)); setSheet(null); }} />
              <Pill title="استایلیست" icon="spark" kind="outline" onPress={() => { setSheet(null); router.navigate('/stylist'); }} />
            </View>
          </>}
          {sheet === 'occ' && <>
            <Text style={{ fontSize: 19, fontWeight: '700', textAlign: 'left', marginBottom: 10 }}>امروز کجا می‌روی؟</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(Object.keys(OCCASIONS) as Occasion[]).map((o) => (
                <Pressable key={o} onPress={() => { setOcc(o); setV(0); setHidden([]); setSheet(null); }} style={{ width: '48.5%', padding: 14, backgroundColor: o === occ ? C.ink : C.soft }}>
                  <Text style={{ fontWeight: '700', color: o === occ ? '#fff' : C.ink, textAlign: 'left' }}>{OCCASIONS[o].label}</Text>
                  <Text style={{ fontSize: 12, color: o === occ ? '#ffffffb3' : C.muted, textAlign: 'left' }}>{OCCASIONS[o].title}</Text>
                </Pressable>))}
            </View>
          </>}
        </View>
      </Modal>
    </View>
  );
}
