import { useEffect, useMemo, useState } from 'react';
import { Alert, I18nManager, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import {
  CATEGORIES, COLORS, OCCASIONS, apiClient, colorHex, colorLabel, fa, faDate, markWorn, migrate, parseRequest, planLook,
  removeGarment, saveLook, stats, styleRules, today, unsaveLook, upsertGarment,
  type Category, type Garment, type Look, type Occasion, type State, type StyleResult,
} from '@poosha/core';

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

const KEY = 'poosha.v2';
const API = process.env.EXPO_PUBLIC_POOSHA_API ?? '';
const C = { bg: '#f6f3ee', card: '#fffdf9', ink: '#1d1b19', muted: '#8a837a', line: '#e8e2d8', soft: '#efe9df', accent: '#1f2a44', danger: '#b3261e' };
type Tab = 'today' | 'closet' | 'stylist' | 'looks';

export default function App() {
  const [s, setS] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>('today');
  const [edit, setEdit] = useState<Partial<Garment> | null>(null);
  const [ai, setAi] = useState(false);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => setS(migrate(v ? JSON.parse(v) : null))); }, []);
  useEffect(() => { if (s) AsyncStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  useEffect(() => { if (API) apiClient(API).status().then((x) => setAi(x.text)).catch(() => setAi(false)); }, []);
  if (!s) return null;
  const up = (f: (x: State) => State) => setS((x) => (x ? f(x) : x));
  const byId = (id: string) => s.wardrobe.find((g) => g.id === id);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
        <View style={st.top}><Text style={st.brand}>پوشا</Text><Text style={st.muted}>{faDate(today())}</Text></View>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }}>
          {tab === 'today' && <TodayScreen s={s} up={up} byId={byId} />}
          {tab === 'closet' && <ClosetScreen s={s} up={up} onEdit={setEdit} />}
          {tab === 'stylist' && <StylistScreen s={s} up={up} byId={byId} ai={ai} />}
          {tab === 'looks' && <LooksScreen s={s} up={up} byId={byId} />}
        </ScrollView>
        {tab === 'closet' && <Pressable style={st.fab} onPress={() => setEdit({})}><Text style={{ color: '#fff', fontSize: 28 }}>+</Text></Pressable>}
        <SafeAreaView edges={['bottom']} style={st.tabbar}>
          {([['today', 'امروز', '☀︎'], ['closet', 'کمد', '👕'], ['stylist', 'استایلیست', '✦'], ['looks', 'استایل‌ها', '❏']] as [Tab, string, string][]).map(([k, l, i]) => (
            <Pressable key={k} style={st.tab} onPress={() => setTab(k)}>
              <Text style={{ fontSize: 18, opacity: tab === k ? 1 : 0.45 }}>{i}</Text>
              <Text style={[st.tabText, tab === k && { color: C.ink, fontWeight: '700' }]}>{l}</Text>
            </Pressable>
          ))}
        </SafeAreaView>
        {edit && <Editor g={edit} close={() => setEdit(null)} save={(g) => { up((x) => upsertGarment(x, g as Garment)); setEdit(null); }}
          remove={edit.id ? () => { up((x) => removeGarment(x, edit.id!)); setEdit(null); } : undefined} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

type Up = (f: (x: State) => State) => void;
type ById = (id: string) => Garment | undefined;

function Pic({ g, w = 80 }: { g?: Garment; w?: number }) {
  const h = (w * 4) / 3;
  if (!g) return <View style={{ width: w, height: h }} />;
  if (g.image) return <Image source={{ uri: g.image }} style={{ width: w, height: h, borderRadius: 12 }} />;
  return (
    <View style={{ width: w, height: h, borderRadius: 12, backgroundColor: colorHex(g.color) + '44', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: w * 0.42, height: w * 0.42, borderRadius: w, backgroundColor: colorHex(g.color), borderWidth: 1, borderColor: '#0002' }} />
      <Text style={{ fontSize: 10, color: C.muted, marginTop: 6 }}>{CATEGORIES[g.category]}</Text>
    </View>
  );
}
const Btn = ({ title, onPress, kind = 'primary' }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger' }) => (
  <Pressable onPress={onPress} style={[st.btn, kind === 'ghost' && { backgroundColor: C.soft }, kind === 'danger' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#eac2bd' }]}>
    <Text style={{ color: kind === 'primary' ? '#fff' : kind === 'danger' ? C.danger : C.ink, fontWeight: '600' }}>{title}</Text>
  </Pressable>
);
const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} style={[st.chip, on && { backgroundColor: C.accent, borderColor: C.accent }]}><Text style={{ color: on ? '#fff' : C.ink }}>{label}</Text></Pressable>
);
function LookCard({ look, byId, children }: { look: Look; byId: ById; children?: React.ReactNode }) {
  return (
    <View style={st.card}>
      <View style={st.row}><Text style={[st.h3, { flex: 1 }]}>{look.title}</Text><Text style={st.src}>{look.source === 'ai' ? 'هوش مصنوعی' : 'قواعد محلی'}</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
        {look.ids.map((id) => { const g = byId(id); return g ? <View key={id} style={{ marginEnd: 8, width: 78 }}><Pic g={g} w={78} /><Text numberOfLines={1} style={st.cap}>{g.name}</Text></View> : null; })}
      </ScrollView>
      {look.reason ? <Text style={st.muted}>{look.reason}</Text> : null}
      {children ? <View style={[st.row, { marginTop: 10, flexWrap: 'wrap' }]}>{children}</View> : null}
    </View>
  );
}

function TodayScreen({ s, up, byId }: { s: State; up: Up; byId: ById }) {
  const [occ, setOcc] = useState<Occasion>('daily');
  const [v, setV] = useState(0);
  const res = useMemo(() => styleRules(s.wardrobe, { occasion: occ, locked: [], excluded: [] }), [s.wardrobe, occ]);
  const sts = stats(s);
  return (
    <>
      <Text style={st.h1}>{s.profile.name ? `سلام ${s.profile.name}` : 'سلام'} 👋</Text>
      <Text style={st.muted}>امروز چه می‌پوشی؟</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 12 }}>
        {(Object.keys(OCCASIONS) as Occasion[]).map((o) => <Chip key={o} label={`${OCCASIONS[o].emoji} ${OCCASIONS[o].label}`} on={o === occ} onPress={() => { setOcc(o); setV(0); }} />)}
      </ScrollView>
      {res.ok ? (
        <LookCard look={res.looks[v % res.looks.length]} byId={byId}>
          <Btn title="پوشیدمش" onPress={() => up((x) => markWorn(x, res.looks[v % res.looks.length].ids))} />
          <Btn title="پیشنهاد دیگر" kind="ghost" onPress={() => setV(v + 1)} />
          <Btn title="ذخیره" kind="ghost" onPress={() => up((x) => saveLook(x, res.looks[v % res.looks.length]))} />
        </LookCard>
      ) : <View style={st.notice}><Text>{res.reason}</Text></View>}
      <View style={[st.card, st.row, { justifyContent: 'space-around' }]}>
        {[[sts.total, 'لباس'], [s.saved.length, 'استایل'], [sts.worn, 'روز ثبت‌شده'], [sts.never.length, 'نپوشیده']].map(([n, l]) => (
          <View key={String(l)} style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700' }}>{fa(n)}</Text><Text style={st.muted}>{l}</Text></View>))}
      </View>
    </>
  );
}

function ClosetScreen({ s, onEdit }: { s: State; up: Up; onEdit: (g: Partial<Garment>) => void }) {
  const [cat, setCat] = useState<Category | 'all'>('all');
  const list = s.wardrobe.filter((g) => cat === 'all' || g.category === cat);
  return (
    <>
      <Text style={st.h1}>کمد</Text><Text style={st.muted}>{fa(s.wardrobe.length)} لباس</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 12 }}>
        <Chip label="همه" on={cat === 'all'} onPress={() => setCat('all')} />
        {(Object.keys(CATEGORIES) as Category[]).map((c) => <Chip key={c} label={CATEGORIES[c]} on={cat === c} onPress={() => setCat(c)} />)}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {list.map((g) => <Pressable key={g.id} onPress={() => onEdit(g)} style={{ width: '31%' }}><Pic g={g} w={104} /><Text numberOfLines={1} style={st.cap}>{g.name}</Text></Pressable>)}
      </View>
      {!list.length && <Text style={[st.muted, { textAlign: 'center', marginTop: 40 }]}>کمدت خالی است. با + اولین لباس را اضافه کن.</Text>}
    </>
  );
}

function Editor({ g, close, save, remove }: { g: Partial<Garment>; close: () => void; save: (g: Partial<Garment>) => void; remove?: () => void }) {
  const [d, setD] = useState<Partial<Garment>>({ category: 'top', color: 'black', occasions: ['daily'], season: 'all', name: '', ...g });
  const set = (p: Partial<Garment>) => setD((x) => ({ ...x, ...p }));
  const pick = async (camera: boolean) => {
    const opts = { quality: 0.6, base64: true, allowsEditing: true, aspect: [3, 4] as [number, number] };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = r.assets?.[0];
    if (a?.base64) set({ image: `data:image/jpeg;base64,${a.base64}` });
  };
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 20 }}>
        <View style={st.row}><Text style={[st.h1, { flex: 1 }]}>{g.id ? 'ویرایش لباس' : 'لباس تازه'}</Text><Pressable onPress={close}><Text style={{ fontSize: 22 }}>✕</Text></Pressable></View>
        <View style={{ alignItems: 'center', marginVertical: 12 }}><Pic g={d as Garment} w={140} /></View>
        <View style={[st.row, { justifyContent: 'center' }]}><Btn title="📷 دوربین" kind="ghost" onPress={() => pick(true)} /><Btn title="🖼 گالری" kind="ghost" onPress={() => pick(false)} /></View>
        <Text style={st.label}>نام</Text>
        <TextInput style={st.input} value={d.name} onChangeText={(name) => set({ name })} placeholder="مثلاً کت سرمه‌ای" textAlign="right" />
        <Text style={st.label}>دسته</Text>
        <View style={st.wrap}>{(Object.keys(CATEGORIES) as Category[]).map((c) => <Chip key={c} label={CATEGORIES[c]} on={d.category === c} onPress={() => set({ category: c })} />)}</View>
        <Text style={st.label}>رنگ · {colorLabel(d.color!)}</Text>
        <View style={st.wrap}>{Object.entries(COLORS).map(([k, c]) => <Pressable key={k} onPress={() => set({ color: k })} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.hex, margin: 4, borderWidth: d.color === k ? 3 : 1, borderColor: d.color === k ? C.accent : C.line }} />)}</View>
        <Text style={st.label}>مناسبت‌ها</Text>
        <View style={st.wrap}>{(Object.keys(OCCASIONS) as Occasion[]).map((o) => { const on = d.occasions?.includes(o); return <Chip key={o} label={OCCASIONS[o].label} on={on} onPress={() => set({ occasions: on ? d.occasions!.filter((x) => x !== o) : [...(d.occasions ?? []), o] })} />; })}</View>
        <View style={{ height: 16 }} />
        <Btn title="ذخیره" onPress={() => (d.name?.trim() ? save({ ...d, name: d.name.trim() }) : Alert.alert('نام لباس را بنویس'))} />
        {remove && <View style={{ marginTop: 10 }}><Btn title="حذف از کمد" kind="danger" onPress={() => Alert.alert('حذف شود؟', '', [{ text: 'انصراف' }, { text: 'حذف', style: 'destructive', onPress: remove }])} /></View>}
      </ScrollView>
    </Modal>
  );
}

function StylistScreen({ s, up, byId, ai }: { s: State; up: Up; byId: ById; ai: boolean }) {
  const [text, setText] = useState('');
  const [res, setRes] = useState<StyleResult | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    const req = parseRequest(text, s.wardrobe);
    setBusy(true);
    try { setRes(ai ? await apiClient(API).style(s.wardrobe, req) : styleRules(s.wardrobe, req)); } finally { setBusy(false); }
  };
  return (
    <>
      <Text style={st.h1}>استایلیست</Text>
      <Text style={st.muted}>{ai ? 'هوش مصنوعی رایگان فقط از کمد خودت پیشنهاد می‌دهد.' : 'حالت قواعد محلی (بدون هوش مصنوعی).'}</Text>
      <View style={[st.card, st.row, { marginTop: 12, padding: 6 }]}>
        <TextInput style={{ flex: 1, padding: 10 }} value={text} onChangeText={setText} placeholder="امروز کجا می‌روی؟" onSubmitEditing={run} textAlign="right" />
        <Btn title={busy ? '…' : 'بفرست'} onPress={run} />
      </View>
      {res && !res.ok && <View style={st.notice}><Text>{res.reason}</Text></View>}
      {res?.ok && res.looks.map((l) => <LookCard key={l.id} look={l} byId={byId}>
        <Btn title="ذخیره" onPress={() => up((x) => saveLook(x, l))} />
        <Btn title="برای امروز" kind="ghost" onPress={() => up((x) => planLook(x, today(), l.ids, l.title))} />
      </LookCard>)}
    </>
  );
}

function LooksScreen({ s, up, byId }: { s: State; up: Up; byId: ById }) {
  return (
    <>
      <Text style={st.h1}>استایل‌ها</Text>
      {s.saved.length ? s.saved.map((l) => <LookCard key={l.id} look={l} byId={byId}><Btn title="حذف" kind="danger" onPress={() => up((x) => unsaveLook(x, l.id))} /></LookCard>)
        : <Text style={[st.muted, { marginTop: 30, textAlign: 'center' }]}>هنوز استایلی ذخیره نکرده‌ای.</Text>}
    </>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 18, paddingTop: 6 },
  brand: { fontSize: 22, fontWeight: '800', color: C.ink },
  h1: { fontSize: 26, fontWeight: '700', color: C.ink, textAlign: 'left' },
  h3: { fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'left' },
  muted: { color: C.muted, textAlign: 'left' },
  cap: { fontSize: 12, color: C.muted, marginTop: 4, textAlign: 'center' },
  label: { color: C.muted, marginTop: 16, marginBottom: 6, textAlign: 'left' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 16, marginVertical: 8, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  chip: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginEnd: 8 },
  btn: { paddingVertical: 11, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center' },
  input: { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 12 },
  notice: { backgroundColor: '#fbf3e4', padding: 14, borderRadius: 14, marginVertical: 8 },
  src: { fontSize: 11, color: C.muted, backgroundColor: C.soft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  fab: { position: 'absolute', bottom: 100, left: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', elevation: 6 },
  tabbar: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line, paddingTop: 8 },
  tab: { alignItems: 'center', paddingHorizontal: 10, paddingBottom: 6 },
  tabText: { fontSize: 11, color: C.muted },
});
