import { Modal } from 'react-native';
import { Grip, useFrame, Search } from '../src/frame';
// Processing queue + review: photos are cleaned on this phone one by one; the user checks each before saving.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  inventoryKind,
  inventoryKinds,
  inventoryFields,
  CATEGORIES,
  COLORS,
  OCCASIONS,
  type Occasion,
  SEASONS,
  colorLabel,
  fa,
  upsertGarment,
  type Garment,
  type Season,
} from '@poosha/core';
import { predict, teach } from '@poosha/core/learning';
import { draftName } from '@poosha/core/vision';
import { isSandals } from '@poosha/core/agents';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Engine } from '@poosha/api-client';
import { finishServerClean, pending, photoData, processPhoto, type Processed } from '../src/intake';
import { client, useStore } from '../src/store';
import { agentOutcome, runAgent } from '../src/agents';
import { C, Chip, Icon, IconBtn, Pic, Pill } from '../src/ui';

type Job = {
  confirmed?: boolean;
  learned?: boolean;
  id: string;
  uri: string;
  seed?: Partial<Garment>;
  hint?: { category: string; p: number; also?: string[] }; // A1, from the whole photo
  status: 'queued' | 'working' | 'ready' | 'error';
  reading?: boolean; // A3 is still reading category and colour: saving now would keep the first guess
  out?: Processed;
  draft: Partial<Garment>;
  look?: Look;
  open?: boolean;
  ai?: { cutout: string | null; pretty: string; engine: string };
  aiError?: string;
  readBy?: string;
  filled?: { image: string; engine: string };
  filling?: boolean;
  fillNote?: string;
  agent?: { callId: string; said: Partial<Garment>; ranOn: string }; // A3 attribute reader's answer, for the quality log
};
type Look = 'filled' | 'ai' | 'pretty' | 'cut' | 'photo';
const LOOKS: [Look, string][] = [
  ['filled', 'تکمیل‌شده با هوش مصنوعی'],
  ['ai', 'هوش مصنوعی'],
  ['pretty', 'مرتب‌شده'],
  ['cut', 'بدون پس‌زمینه'],
  ['photo', 'عکس اصلی'],
];
const imageOf = (j: Job) => {
  const o = j.out;
  if (!o) return undefined;
  const l = j.look ?? 'photo';
  return (
    (l === 'filled' && j.filled?.image) ||
    (l === 'ai' && j.ai?.pretty) ||
    (l === 'pretty' && o.pretty) ||
    (l !== 'photo' && o.cutout) ||
    o.photo
  );
};
const hasLook = (j: Job, k: Look) =>
  k === 'filled'
    ? !!j.filled
    : k === 'ai'
      ? !!j.ai
      : k === 'pretty'
        ? !!j.out?.pretty
        : k === 'cut'
          ? !!j.out?.cutout
          : true;
const KEY = 'poosha.engines';

export default function Review() {
  const { up, s } = useStore();
  const change = (j: Job, fields: Partial<Garment>) =>
    patch(j.id, (x) => {
      const d = x.draft,
        next = { ...d, ...fields };
      if (!d.name || d.name === draftName(d.category!, d.color!, d.detail)) next.name = draftName(next.category!, next.color!, next.detail);
      return { draft: next, confirmed: !!fields.category || x.confirmed };
    });
  const { dir, kind, t } = useFrame(),
    [sheet, show] = useState<{ job: Job; brand: boolean }>(),
    [query, setQuery] = useState('');
  const brands = Array.from(new Set(s.wardrobe.map((g) => g.brand).filter((b): b is string => !!b)));
  const [seeds] = useState(() => pending.seeds);
  const [multi] = useState(() => !!pending.multi);
  const [jobs, setJobs] = useState<Job[]>(() =>
    pending.uris.map((uri, i) => ({
      id: `${Date.now()}-${i}`,
      uri,
      seed: pending.seeds?.[i],
      hint: pending.multi ? pending.hints?.[i] : undefined,
      status: 'queued',
      draft: {},
    })),
  );
  const patch = (id: string, p: Partial<Job> | ((j: Job) => Partial<Job>)) =>
    setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...(typeof p === 'function' ? p(j) : p) } : j)));
  useEffect(() => {
    let stop = false;
    (async () => {
      for (const j of jobs) {
        if (stop) return;
        patch(j.id, { status: 'working' });
        await new Promise((r) => setTimeout(r, 16));
        try {
          const out = await processPhoto(j.uri, 512, multi);
          const a = out.analysis;
          // A1 saw the whole photo (a dress next to a jacket), so its confident category beats a reading of the crop alone.
          // 0.35: at that score A1's category was right 85% of the time on 400 test flat-lays.
          const hinted = j.hint && j.hint.p >= 0.35 && j.hint.category in CATEGORIES ? (j.hint.category as Garment['category']) : undefined;
          const learned = !j.seed?.category && !hinted ? predict(s.labels, out.features) : undefined;
          const category = j.seed?.category ?? hinted ?? learned ?? a.category;
          const colour = (multi && a.boxColor) || a.color;
          patch(j.id, {
            status: 'ready',
            reading: !j.seed?.category,
            learned: !!learned,
            open: jobs.length === 1 || (!learned && !hinted && !j.seed?.category && (!a.ok || a.categoryConfidence < 0.6)),
            out,
            look: out.cutout && a.confidence >= 0.45 ? 'cut' : 'photo',
            draft: {
              name: draftName(category, j.seed?.color ?? colour),
              category,
              color: colour,
              season: 'all',
              occasions: ['daily'],
              ...Object.fromEntries(Object.entries(j.seed ?? {}).filter(([, v]) => v !== undefined)),
            },
          });
          // A3 attribute reader (phone model in a development build, else the laptop). The user's own seed or a learned
          // category wins; A3 fills what is still a guess and its answer is logged against what the user saves.
          if (!j.seed?.category) {
            try {
              const img = out.cutout ?? (await photoData(j.uri));
              type A3 = Record<'category' | 'color' | 'season' | 'style' | 'type', { value: string; p: number; alternatives?: [string, number][] }>;
              // At most 20 s (the laptop can be slow while it trains); after that the first guess stays and Save is free.
              const r = await Promise.race([
                runAgent<A3>('a3-attributes', { image: img }),
                new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 20_000)),
              ]);
              if (r.ranOn !== 'rules') {
                const o = r.output;
                // A crop of a multi-garment photo: when A3's category is one A1 also proposed for this box, two models agree,
                // so 30% is enough (else the outline rule decides, and it reads a pair of sandals as two trouser legs).
                const a3cat = o.category.value === 'jewelry' ? 'accessory' : o.category.value;
                const backed = !!multi && !!j.hint && (j.hint.category === a3cat || !!j.hint.also?.includes(a3cat));
                const fields: Partial<Garment> =
                  o.category.value === 'not_clothing' || o.category.p < (backed ? 0.3 : 0.6) ? {} : o.category.value === 'jewelry' ? { category: 'accessory', detail: 'jewelry' } : { category: o.category.value as Garment['category'] };
                // A crop: A3 learned from single studio photos and reads the floor around a piece (white for black sandals at
                // 83%), so the colour is one of those covering 25%+ of the box (which ignores the floor), the one A3 rates
                // highest: black sandals with beige insoles are box beige 42% / black 37%, A3 white 65% / black 24%.
                // Otherwise the on-device colour is measured on the cut-out; when the cut-out failed (beige on a light floor) it
                // measured the floor too, so A3's reading is the better one even when unsure.
                const a3p = (c: string) => (c === o.color.value ? o.color.p : o.color.alternatives?.find(([k]) => k === c)?.[1] ?? 0);
                if (multi && a.boxColors?.length) fields.color = [...a.boxColors].sort((x, y) => a3p(y) - a3p(x))[0];
                else if (multi && a.boxColor) fields.color = a.boxColor;
                else if (o.color.p >= 0.45) fields.color = o.color.value;
                else if (!(a.ok && out.cutout) && o.color.p >= 0.15) fields.color = o.color.value;
                if (o.season.p >= 0.6) fields.season = (o.season.value === 'summer' || o.season.value === 'winter' ? o.season.value : 'all') as Season;
                if (hinted) {
                  delete fields.category; // A1's category stays; A3 adds colour and season
                  delete fields.detail;
                }
                patch(j.id, (x) => {
                  // A shoe whose A3 type is a sandal is saved as «صندل»; a piece that is no longer a shoe drops it.
                  const cat = (hinted ?? learned ?? fields.category ?? x.draft.category)!;
                  const detail = cat === 'shoes' && isSandals(o.type) ? 'sandals' : cat === 'shoes' || x.draft.detail !== 'sandals' ? (fields.detail ?? x.draft.detail) : undefined;
                  const said = { ...fields, ...(detail === 'sandals' ? { detail } : {}) };
                  const color = fields.color ?? x.draft.color!;
                  return {
                  open: x.open || (!fields.category && !learned && !hinted),
                  agent: { callId: r.callId, said, ranOn: r.ranOn },
                  draft: x.confirmed ? x.draft : { ...x.draft, ...(learned ? { color } : said), detail, name: draftName(cat, color, detail) },
                  readBy: x.readBy ?? `${hinted ? `A1 دسته (${fa(Math.round(j.hint!.p * 100))}٪) · ` : backed && fields.category ? 'دسته: A1 و A3 هم‌نظر · ' : ''}A3 (${r.ranOn === 'phone' ? 'روی گوشی' : 'لپ‌تاپ'}، ${fa(Math.round(r.confidence * 100))}٪)`,
                  aiError: o.category.value === 'not_clothing' ? 'به نظر لباس نیست؛ دسته را خودت انتخاب کن.' : x.aiError,
                  };
                });
              }
            } catch {
              // laptop away and no phone model: the on-device rules result stays
            } finally {
              patch(j.id, { reading: false });
            }
          }
        } catch {
          patch(j.id, { status: 'error' });
        }
      }
    })();
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Optional engines the Poosha server has keys for. The free on-device result stays unless the user runs one.
  // (The on-device ISNet model needs a custom app build; Expo Go cannot load it, so the phone offers server engines.)
  const [advanced, setAdvanced] = useState(false);
  const [avail, setAvail] = useState<{ clean: Engine[]; read: Engine[] }>({ clean: [], read: [] });
  const [choice, setChoice] = useState({ clean: 'classic', read: 'rules' });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    client.ai
      .engines()
      .then(setAvail)
      .catch(() => {});
    AsyncStorage.getItem(KEY)
      .then((v) => v && setChoice((c) => ({ ...c, ...JSON.parse(v) })))
      .catch(() => {});
  }, []);
  const pick = (p: Partial<typeof choice>) => {
    const c = { ...choice, ...p };
    setChoice(c);
    setConsent(false);
    AsyncStorage.setItem(KEY, JSON.stringify(c)).catch(() => {});
  };
  const cleaner = avail.clean.find((x) => x.id === choice.clean),
    reader = avail.read.find((x) => x.id === choice.read);
  const outside = [cleaner, reader].filter((x): x is Engine => !!x?.hosted);
  const runEngines = async () => {
    setBusy(true);
    for (const j of jobs) {
      if (j.status !== 'ready') continue;
      let big: string;
      try {
        big = await photoData(j.uri);
      } catch {
        patch(j.id, { aiError: 'عکس باز نشد.' });
        continue;
      }
      if (cleaner) {
        try {
          patch(j.id, {
            ai: finishServerClean(await client.ai.clean(big, cleaner.id, consent)),
            look: 'ai',
            aiError: undefined,
          });
        } catch (e) {
          patch(j.id, { aiError: `${cleaner.label}: ${(e as Error).message}؛ نتیجه‌ی روی گوشی نگه داشته شد.` });
        }
      }
      if (reader) {
        try {
          const { engine: _e, model, ...t } = await client.ai.read(big, reader.id, consent);
          patch(j.id, (x) => ({
            draft: x.confirmed ? x.draft : { ...x.draft, ...t },
            readBy: `${reader.label} (${model})`,
          }));
        } catch (e) {
          patch(j.id, (x) => ({
            aiError: [x.aiError, `${reader.label}: ${(e as Error).message}`].filter(Boolean).join(' · '),
          }));
        }
      }
    }
    setBusy(false);
  };
  const fillJob = async (j: Job) => {
    const cut = j.ai?.cutout ?? j.out?.cutout;
    if (!cut) return;
    patch(j.id, { filling: true, fillNote: undefined });
    try {
      const r = await client.ai.fill(cut, j.draft.category ?? 'top');
      if (!r.filled) patch(j.id, { filling: false, fillNote: 'بخش پنهانی پیدا نشد؛ لباس کامل است.' });
      else {
        const f = finishServerClean({ image: r.image, cutout: true, engine: r.engine });
        patch(j.id, {
          filling: false,
          filled: { image: f.pretty, engine: r.engine },
          look: 'filled',
          fillNote: `${fa(Math.round(r.share * 100))}٪ از لباس با هوش مصنوعی (${r.engine === 'sd-inpaint' ? 'Stable Diffusion' : 'OpenCV'}) روی لپ‌تاپ تکمیل شد. اگر نخواستی، «بدون پس‌زمینه» را بزن.`,
        });
      }
    } catch (e) {
      patch(j.id, { filling: false, fillNote: `تکمیل نشد: ${(e as Error).message}` });
    }
  };
  const ready = jobs.filter((j) => j.status === 'ready');
  const done = jobs.filter((j) => j.status === 'ready' || j.status === 'error').length;
  const save = () => {
    for (const j of ready)
      if (j.agent) {
        const now = { category: j.draft.category, color: j.draft.color, season: j.draft.season, detail: j.draft.detail };
        const said = { ...now, ...j.agent.said };
        const edited = Object.keys(j.agent.said).some((k) => JSON.stringify(said[k as keyof typeof said]) !== JSON.stringify(now[k as keyof typeof now]));
        void agentOutcome(j.agent.callId, 'a3-attributes', edited ? 'edited' : 'kept', j.agent.said, now);
      }
    up((s) =>
      ready.reduce(
        (st, j) =>
          upsertGarment(
            j.confirmed && j.out?.features
              ? { ...st, labels: teach(st.labels, { features: j.out.features, category: j.draft.category! }) }
              : st,
            {
              name: (j.draft.name ?? '').trim() || draftName(j.draft.category ?? 'top', j.draft.color ?? 'black', j.draft.detail),
              category: j.draft.category ?? 'top',
              detail: j.draft.detail,
              price: j.draft.price,
              color: j.draft.color ?? 'black',
              occasions: j.draft.occasions?.length ? j.draft.occasions : ['daily'],
              season: j.draft.season ?? 'all',
              brand: j.draft.brand,
              notes: j.draft.notes,
              image: imageOf(j),
            },
          ),
        s,
      ),
    );
    pending.uris = [];
    pending.seeds = undefined;
    pending.multi = undefined;
    pending.hints = undefined;
    router.dismissTo('/closet');
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'white', direction: dir }}>
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8 }}
      >
        <IconBtn n="close" label="بستن" onPress={() => router.back()} />
        <Text style={{ fontWeight: '600' }}>{t('New items', 'لباس‌های جدید')}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 22, fontWeight: '700', textAlign: 'left' }}>
          {done < jobs.length
            ? t('Preparing ' + done + ' of ' + jobs.length, `در حال آماده‌سازی ${fa(done)} از ${fa(jobs.length)}`)
            : t(
                ready.length === 1 ? '1 item ready' : ready.length + ' items ready',
                `${fa(ready.length)} لباس آماده است`,
              )}
        </Text>
        <Text style={{ color: C.muted, fontSize: 13.5, marginTop: 2, textAlign: 'left' }}>
          {seeds?.length
            ? 'اطلاعات واردشده را پیش از ذخیره بررسی کن.'
            : t(
                'Check the category and color. Poosha learns from your category choices on this device.',
                'دسته و رنگ را بررسی کن. با انتخاب دسته، پوشا از شکل لباس روی همین دستگاه یاد می‌گیرد.',
              )}
        </Text>
        <View style={{ height: 3, backgroundColor: C.soft, borderRadius: 2, marginVertical: 10, overflow: 'hidden' }}>
          <View style={{ height: 3, width: `${(done / Math.max(1, jobs.length)) * 100}%`, backgroundColor: C.ink }} />
        </View>
        {jobs.length === 0 && <Pill title="انتخاب عکس" onPress={() => router.replace('/add')} />}
        {(avail.clean.length > 0 || avail.read.length > 0) && (
          <Pill
            kind="outline"
            title={advanced ? 'بستن ابزارهای پیشرفته' : 'ابزارهای پیشرفته روی سرور'}
            onPress={() => setAdvanced(!advanced)}
          />
        )}
        {advanced && (
          <View style={{ gap: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: C.line, marginBottom: 8 }}>
            <Text style={{ fontSize: 12.5, color: C.muted, textAlign: 'left' }}>تمیز کردن عکس</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
              <Chip label="روش ساده · رایگان" on={!cleaner} onPress={() => pick({ clean: 'classic' })} />
              {avail.clean.map((x) => (
                <Chip
                  key={x.id}
                  label={`${x.label}${x.hosted ? ' · پولی' : ''}`}
                  on={cleaner?.id === x.id}
                  onPress={() => pick({ clean: x.id })}
                />
              ))}
            </View>
            {avail.read.length > 0 && (
              <>
                <Text style={{ fontSize: 12.5, color: C.muted, textAlign: 'left' }}>تشخیص لباس</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
                  <Chip label="حدس روی گوشی · رایگان" on={!reader} onPress={() => pick({ read: 'rules' })} />
                  {avail.read.map((x) => (
                    <Chip
                      key={x.id}
                      label={`${x.label}${x.hosted ? ' · پولی' : ''}`}
                      on={reader?.id === x.id}
                      onPress={() => pick({ read: x.id })}
                    />
                  ))}
                </View>
              </>
            )}
            {outside.length > 0 && (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: consent }}
                onPress={() => setConsent((c) => !c)}
                style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 5,
                    borderWidth: 1.5,
                    borderColor: C.ink,
                    backgroundColor: consent ? C.ink : 'transparent',
                    marginTop: 1,
                  }}
                />
                <Text style={{ flex: 1, fontSize: 12.5, textAlign: 'left' }}>
                  اجازه می‌دهم این عکس‌ها به {outside.map((x) => x.label).join(' و ')} فرستاده شوند. ممکن است برای هر
                  عکس هزینه داشته باشد.
                </Text>
              </Pressable>
            )}
            {(cleaner || reader) && (
              <Pill
                small
                title={busy ? 'در حال اجرا…' : `ارسال و اجرای ${fa(ready.length)} لباس`}
                disabled={busy || done < jobs.length || (outside.length > 0 && !consent)}
                onPress={runEngines}
              />
            )}
          </View>
        )}
        {jobs.map((j) => {
          const a = j.out?.analysis;
          const warn = a
            ? !a.ok
              ? `${a.reason} عکس اصلی نگه داشته شد.`
              : a.confidence < 0.5
                ? 'لبه‌ی لباس مطمئن نیست؛ نتیجه را نگاه کن.'
                : a.categoryConfidence < 0.6
                  ? 'دسته را بررسی کن.'
                  : ''
            : '';
          return (
            <View key={j.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {j.out ? (
                  <Pic g={{ image: imageOf(j) }} w={70} h={84} radius={4} />
                ) : (
                  <View
                    style={{
                      width: 70,
                      height: 84,
                      backgroundColor: C.panel,
                      borderRadius: 4,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ActivityIndicator color={C.ink} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  {j.status === 'ready' ? (
                    <>
                      <TextInput
                        accessibilityLabel="نام لباس"
                        value={j.draft.name}
                        onChangeText={(name) => patch(j.id, (x) => ({ draft: { ...x.draft, name } }))}
                        style={{ fontWeight: '600', fontSize: 14.5, textAlign: 'right', padding: 0 }}
                      />
                      <Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>
                        {kind(inventoryKind({ category: j.draft.category!, detail: j.draft.detail }))} ·{' '}
                        {t(j.draft.color!, colorLabel(j.draft.color!))} · {t(j.draft.season!, SEASONS[j.draft.season!])}
                      </Text>
                      {j.learned && !j.confirmed && !j.readBy && (
                        <Text style={{ color: C.accent }}>پیشنهاد از انتخاب‌های قبلی تو</Text>
                      )}
                      {j.ai || j.readBy ? (
                        <Text style={{ fontSize: 11.5, color: C.muted, textAlign: 'left' }}>
                          {[
                            j.ai && `عکس: ${avail.clean.find((x) => x.id === j.ai!.engine)?.label ?? j.ai.engine}`,
                            j.readBy && `تشخیص: ${j.readBy}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      ) : null}
                      {j.aiError ? (
                        <Text style={{ color: C.warn, fontSize: 11.5, textAlign: 'left' }}>{j.aiError}</Text>
                      ) : null}
                      {warn && !j.ai ? (
                        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', marginTop: 2 }}>
                          <Icon n="warn" s={14} c={C.warn} />
                          <Text style={{ color: C.warn, fontSize: 11.5, flex: 1, textAlign: 'left' }}>{warn}</Text>
                        </View>
                      ) : null}
                    </>
                  ) : (
                    <Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>
                      {j.status === 'error'
                        ? 'این عکس باز نشد.'
                        : j.status === 'working'
                          ? 'در حال حذف پس‌زمینه…'
                          : 'در صف'}
                    </Text>
                  )}
                </View>
                {j.status === 'ready' && (
                  <IconBtn
                    n="pencil"
                    label="ویرایش"
                    bg={C.soft}
                    size={36}
                    onPress={() => patch(j.id, { open: !j.open })}
                  />
                )}
                {j.status !== 'working' && (
                  <IconBtn
                    n="close"
                    label="برداشتن"
                    size={36}
                    onPress={() => setJobs((js) => js.filter((x) => x.id !== j.id))}
                  />
                )}
              </View>
              {j.open && j.status === 'ready' && (
                <View style={{ gap: 8, marginTop: 10 }}>
                  <Pic g={{ image: imageOf(j) }} w="100%" h={166} radius={14} bg={C.bg} />
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
                    <Pill
                      kind="outline"
                      title={j.draft.brand || t('Select brand', 'انتخاب برند')}
                      onPress={() => {
                        setQuery('');
                        show({ job: j, brand: true });
                      }}
                    />
                    <Pill
                      kind="outline"
                      title={kind(inventoryKind({ category: j.draft.category!, detail: j.draft.detail }))}
                      onPress={() => show({ job: j, brand: false })}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {Object.entries(COLORS).map(([k, c]) => (
                      <Pressable
                        key={k}
                        accessibilityLabel={c.label}
                        onPress={() => change(j, { color: k })}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 13,
                          backgroundColor: c.hex,
                          borderWidth: j.draft.color === k ? 3 : 1,
                          borderColor: j.draft.color === k ? C.ink : C.line,
                        }}
                      />
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
                    {(Object.keys(SEASONS) as Season[]).map((x) => (
                      <Chip
                        key={x}
                        label={SEASONS[x]}
                        on={j.draft.season === x}
                        onPress={() => patch(j.id, (y) => ({ draft: { ...y.draft, season: x } }))}
                      />
                    ))}
                  </View>
                  <Text style={{ color: C.muted }}>مناسبت</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
                    {(Object.keys(OCCASIONS) as Occasion[]).map((o) => {
                      const current = j.draft.occasions ?? [];
                      return (
                        <Chip
                          key={o}
                          label={OCCASIONS[o].label}
                          on={current.includes(o)}
                          onPress={() =>
                            change(j, {
                              occasions: current.includes(o) ? current.filter((v) => v !== o) : [...current, o],
                            })
                          }
                        />
                      );
                    })}
                  </View>
                  {multi && (j.ai?.cutout || j.out?.cutout) && !j.filled && (
                    <Pill
                      small
                      kind="outline"
                      title={j.filling ? 'در حال تکمیل روی لپ‌تاپ…' : 'تکمیل بخش‌های پنهان (هوش مصنوعی)'}
                      disabled={j.filling}
                      onPress={() => fillJob(j)}
                    />
                  )}
                  {j.fillNote ? (
                    <Text style={{ color: C.muted, fontSize: 11.5, textAlign: 'left' }}>{j.fillNote}</Text>
                  ) : null}
                  {(j.out?.cutout || j.ai) && (
                    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      {LOOKS.filter(([k]) => hasLook(j, k)).map(([k, l]) => (
                        <Chip
                          key={k}
                          label={l}
                          on={(j.look ?? 'photo') === k}
                          onPress={() => patch(j.id, { look: k })}
                        />
                      ))}
                    </View>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
      <View style={{ position: 'absolute', bottom: 30, left: 16, right: 16 }}>
        <Pill
          title={
            done < jobs.length ? 'کمی صبر کن…' : jobs.some((j) => j.reading) ? 'در حال خواندن دسته و رنگ…' : t('Add to Closet', `افزودن ${fa(ready.length)} لباس به کمد`)
          }
          disabled={busy || jobs.some((j) => j.filling || j.reading) || !ready.length || done < jobs.length}
          onPress={save}
        />
      </View>
      <Modal visible={!!sheet} transparent animationType="slide" onRequestClose={() => show(undefined)}>
        {sheet && (
          <View style={{ flex: 1, direction: dir, backgroundColor: '#0008', justifyContent: 'flex-end' }}>
            <Pressable style={{ flex: 1 }} onPress={() => show(undefined)} />
            <View
              style={{
                height: sheet.brand ? '91%' : '72%',
                borderTopLeftRadius: 40,
                borderTopRightRadius: 40,
                paddingHorizontal: 20,
                backgroundColor: '#141414',
              }}
            >
              <Grip />
              {sheet.brand ? (
                <View style={{ flexDirection: 'row', marginVertical: 14 }}>
                  <Search
                    dark
                    autoFocus
                    style={{ backgroundColor: '#303030' }}
                    placeholder={t('Search brands', 'جستجوی برند')}
                    value={query}
                    onChangeText={setQuery}
                    onSubmitEditing={() => {
                      change(sheet.job, { brand: query.trim() });
                      show(undefined);
                    }}
                  />
                </View>
              ) : (
                <Text style={{ fontSize: 22, color: 'white', fontWeight: '600', marginVertical: 16 }}>
                  {t('Select Category', 'انتخاب دسته')}
                </Text>
              )}
              <ScrollView
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
                contentContainerStyle={{ paddingBottom: 42 }}
              >
                {sheet.brand
                  ? [
                      ...new Set([
                        query.trim(),
                        ...brands.filter((b) => b.toLowerCase().includes(query.trim().toLowerCase())),
                      ]),
                    ]
                      .filter(Boolean)
                      .concat('')
                      .map((b) => (
                        <Pressable
                          key={b}
                          style={{ height: 62, gap: 14, flexDirection: 'row', alignItems: 'center' }}
                          onPress={() => {
                            change(sheet.job, { brand: b });
                            show(undefined);
                          }}
                        >
                          {!!b && (
                            <Text
                              style={{
                                padding: 11,
                                textAlign: 'center',
                                backgroundColor: 'white',
                                width: 43,
                                height: 43,
                                borderRadius: 22,
                                overflow: 'hidden',
                              }}
                            >
                              {b.slice(0, 1)}
                            </Text>
                          )}
                          <Text style={{ color: b ? 'white' : '#aaa', fontSize: 16 }}>
                            {b || t('No brand', 'بدون برند')}
                          </Text>
                        </Pressable>
                      ))
                  : inventoryKinds.map((k, i) => (
                      <Pressable
                        key={k}
                        style={{
                          height: 62,
                          borderRadius: 7,
                          backgroundColor:
                            inventoryKind({ category: sheet.job.draft.category!, detail: sheet.job.draft.detail }) === k
                              ? '#454545'
                              : 'transparent',
                          justifyContent: 'center',
                          paddingHorizontal: 10,
                        }}
                        onPress={() => {
                          change(sheet.job, inventoryFields(k));
                          show(undefined);
                        }}
                      >
                        <Text style={{ color: 'white', fontSize: 16 }}>
                          {['👚', '👖', '👗', '🧥', '👟', '👜', '🕶', '💍', '🛍', '👔'][i]} {kind(k)}
                        </Text>
                      </Pressable>
                    ))}
              </ScrollView>
            </View>
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}
