// Processing queue + review: photos are cleaned on this phone one by one; the user checks each before saving.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { CATEGORIES, COLORS, SEASONS, colorLabel, fa, upsertGarment, type Category, type Garment, type Season } from '@poosha/core';
import { draftName } from '@poosha/core/vision';
import { pending, processPhoto, type Processed } from '../src/intake';
import { useStore } from '../src/store';
import { C, Chip, Icon, IconBtn, Pic, Pill } from '../src/ui';

type Job = { id: string; uri: string; seed?: Partial<Garment>; status: 'queued' | 'working' | 'ready' | 'error'; out?: Processed; draft: Partial<Garment>; look?: Look; open?: boolean };
type Look = 'pretty' | 'cut' | 'photo';
const LOOKS: [Look, string][] = [['pretty', 'مرتب‌شده'], ['cut', 'بدون پس‌زمینه'], ['photo', 'عکس اصلی']];
const imageOf = (j: Job) => { const o = j.out; if (!o) return undefined; const l = j.look ?? 'photo'; return (l === 'pretty' && o.pretty) || (l !== 'photo' && o.cutout) || o.photo; };

export default function Review() {
  const { up } = useStore();
  const [seeds] = useState(() => pending.seeds);
  const [jobs, setJobs] = useState<Job[]>(() => pending.uris.map((uri, i) => ({ id: `${Date.now()}-${i}`, uri, seed: pending.seeds?.[i], status: 'queued', draft: {} })));
  const patch = (id: string, p: Partial<Job> | ((j: Job) => Partial<Job>)) => setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...(typeof p === 'function' ? p(j) : p) } : j)));
  useEffect(() => {
    let stop = false;
    (async () => {
      for (const j of jobs) {
        if (stop) return;
        patch(j.id, { status: 'working' });
        await new Promise((r) => setTimeout(r, 16));
        try {
          const out = await processPhoto(j.uri);
          const a = out.analysis;
          patch(j.id, { status: 'ready', out, look: out.pretty && a.confidence >= 0.5 ? 'pretty' : out.cutout ? 'cut' : 'photo', draft: { name: draftName(a.category, a.color), category: a.category, color: a.color, season: 'all', occasions: ['daily'], ...j.seed } });
        } catch { patch(j.id, { status: 'error' }); }
      }
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ready = jobs.filter((j) => j.status === 'ready');
  const done = jobs.filter((j) => j.status === 'ready' || j.status === 'error').length;
  const save = () => {
    up((s) => ready.reduce((st, j) => upsertGarment(st, {
      name: (j.draft.name ?? '').trim() || draftName(j.draft.category ?? 'top', j.draft.color ?? 'black'), category: j.draft.category ?? 'top', color: j.draft.color ?? 'black',
      occasions: j.draft.occasions?.length ? j.draft.occasions : ['daily'], season: j.draft.season ?? 'all', brand: j.draft.brand, notes: j.draft.notes,
      image: imageOf(j),
    }), s));
    pending.uris = []; pending.seeds = undefined;
    router.back();
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8 }}>
        <IconBtn n="close" label="بستن" onPress={() => router.back()} /><Text style={{ fontWeight: '600' }}>لباس‌های جدید</Text><View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 22, fontWeight: '700', textAlign: 'left' }}>{done < jobs.length ? `در حال آماده‌سازی ${fa(done)} از ${fa(jobs.length)}` : `${fa(ready.length)} لباس آماده است`}</Text>
        <Text style={{ color: C.muted, fontSize: 13.5, marginTop: 2, textAlign: 'left' }}>{seeds?.length ? 'نام، برند، دسته و رنگ از صفحه‌ی محصول خوانده شد و پس‌زمینه‌ی عکس روی همین گوشی حذف شد. پیش از افزودن نگاهشان کن.' : 'پس‌زمینه روی همین گوشی حذف شد و دسته و رنگ از روی شکل و رنگ حدس زده شد. موارد علامت‌دار را نگاه کن.'}</Text>
        <View style={{ height: 3, backgroundColor: C.soft, borderRadius: 2, marginVertical: 10, overflow: 'hidden' }}><View style={{ height: 3, width: `${(done / Math.max(1, jobs.length)) * 100}%`, backgroundColor: C.ink }} /></View>
        {jobs.map((j) => {
          const a = j.out?.analysis;
          const warn = a ? (!a.ok ? `${a.reason} عکس اصلی نگه داشته شد.` : a.confidence < 0.5 ? 'لبه‌ی لباس مطمئن نیست؛ نتیجه را نگاه کن.' : a.categoryConfidence < 0.6 ? 'دسته را بررسی کن.' : '') : '';
          return (
            <View key={j.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {j.out ? <Pic g={{ image: imageOf(j) }} w={70} h={84} radius={4} /> : <View style={{ width: 70, height: 84, backgroundColor: C.panel, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.ink} /></View>}
                <View style={{ flex: 1 }}>
                  {j.status === 'ready' ? <>
                    <TextInput value={j.draft.name} onChangeText={(name) => patch(j.id, (x) => ({ draft: { ...x.draft, name } }))} style={{ fontWeight: '600', fontSize: 14.5, textAlign: 'right', padding: 0 }} />
                    <Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>{CATEGORIES[j.draft.category!]} · {colorLabel(j.draft.color!)} · {SEASONS[j.draft.season!]}</Text>
                    {warn ? <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: 2 }}><Icon n="warn" s={14} c={C.warn} /><Text style={{ color: C.warn, fontSize: 11.5, flex: 1, textAlign: 'left' }}>{warn}</Text></View> : null}
                  </> : <Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>{j.status === 'error' ? 'این عکس باز نشد.' : j.status === 'working' ? 'در حال حذف پس‌زمینه…' : 'در صف'}</Text>}
                </View>
                {j.status === 'ready' && <IconBtn n="pencil" label="ویرایش" bg={C.soft} size={36} onPress={() => patch(j.id, { open: !j.open })} />}
                {j.status !== 'working' && <IconBtn n="close" label="برداشتن" size={36} onPress={() => setJobs((js) => js.filter((x) => x.id !== j.id))} />}
              </View>
              {j.open && j.status === 'ready' && <View style={{ gap: 8, marginTop: 10 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>{(Object.keys(CATEGORIES) as Category[]).map((c) => <Chip key={c} label={CATEGORIES[c]} on={j.draft.category === c} onPress={() => patch(j.id, (x) => ({ draft: { ...x.draft, category: c } }))} />)}</View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{Object.entries(COLORS).map(([k, c]) => <Pressable key={k} accessibilityLabel={c.label} onPress={() => patch(j.id, (x) => ({ draft: { ...x.draft, color: k } }))} style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.hex, borderWidth: j.draft.color === k ? 3 : 1, borderColor: j.draft.color === k ? C.ink : C.line }} />)}</View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>{(Object.keys(SEASONS) as Season[]).map((x) => <Chip key={x} label={SEASONS[x]} on={j.draft.season === x} onPress={() => patch(j.id, (y) => ({ draft: { ...y.draft, season: x } }))} />)}</View>
                {j.out?.cutout && <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>{LOOKS.filter(([k]) => k !== 'pretty' || j.out?.pretty).map(([k, l]) => <Chip key={k} label={l} on={(j.look ?? 'photo') === k} onPress={() => patch(j.id, { look: k })} />)}</View>}
              </View>}
            </View>);
        })}
      </ScrollView>
      <View style={{ position: 'absolute', bottom: 30, left: 16, right: 16 }}>
        <Pill title={done < jobs.length ? 'کمی صبر کن…' : `افزودن ${fa(ready.length)} لباس به کمد`} disabled={!ready.length || done < jobs.length} onPress={save} />
      </View>
    </SafeAreaView>
  );
}
