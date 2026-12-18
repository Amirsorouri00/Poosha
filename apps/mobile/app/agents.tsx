// Agent lab: every expert agent, where it runs on this phone, and a way to try it and say whether it was right.
// Each try is logged (call + your verdict) for scripts/agents/report.py; no photo is stored.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { AGENTS, ladder, type AgentId } from '@poosha/core/agents';
import { CATEGORIES, COLORS, colorLabel, fa } from '@poosha/core';
import { Text } from '../src/type';
import { Bar } from '../src/social';
import { C, Chip, Pill } from '../src/ui';
import { client, useStore } from '../src/store';
import { TIER, agentOutcome, flushAgentLog, phoneReady, runAgent } from '../src/agents';
import { photoData } from '../src/intake';
import { phoneStylistOn, setPhoneStylist } from '../src/onDevice';

type Card = { id: string; version: string; licence: string; served: boolean; test?: Record<string, unknown>; phone_pte_mb?: number };
const TRY: AgentId[] = ['a3-attributes', 'b1-router', 'b9-moderation', 'b3-compat', 'b8-fit'];
const RUNG: Record<string, string> = { phone: 'گوشی', laptop: 'لپ‌تاپ', server: 'سرور', rules: 'قواعد' };

export default function Agents() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [open, setOpen] = useState<AgentId | null>(null);
  const [sent, setSent] = useState<string>('');
  const [b4, setB4] = useState<'off' | 'on' | 'loading'>('off');
  useEffect(() => {
    client.agents.list().then((r) => setCards(r.agents)).catch(() => setCards([]));
    void phoneStylistOn().then((on) => setB4(on ? 'on' : 'off'));
  }, []);
  const card = (id: string) => cards?.find((c) => c.id === id);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar title="آزمایشگاه عامل‌ها" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
        <Text style={{ color: C.muted, textAlign: 'left' }}>
          {`این گوشی: رده‌ی ${TIER}. هر عامل اول روی گوشی (نسخه‌ی توسعه)، بعد روی لپ‌تاپ و در آخر با قواعد اجرا می‌شود. بعد از هر امتحان بگو درست بود یا نه؛ ثبت می‌شود تا کیفیت را بسنجیم.`}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill small kind="outline" title="ارسال گزارش‌ها به لپ‌تاپ" onPress={async () => {
              setSent('در حال ارسال…');
              const r = await flushAgentLog();
              setSent(r.error ? `ارسال نشد (${r.error})؛ ${fa(r.waiting)} رویداد منتظر است` : `${fa(r.sent)} رویداد ارسال شد`);
            }} />
          {!!sent && <Text style={{ color: C.muted, alignSelf: 'center' }}>{sent}</Text>}
        </View>
        {TIER === 'T3' && !!card('b4-stylist')?.phone_pte_mb && (
          <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 12, gap: 6 }}>
            <Text style={{ textAlign: 'left' }}>
              {b4 === 'on'
                ? phoneReady('b4-stylist') ? 'استایلیست روی این گوشی فعال است؛ بدون اینترنت و بدون ارسال کمدت جواب می‌دهد.' : 'استایلیست روی گوشی روشن است؛ دانلود از لپ‌تاپ…'
                : `استایلیست را روی همین گوشی اجرا کن (حدود ${fa(card('b4-stylist')!.phone_pte_mb!)} مگابایت از لپ‌تاپ دانلود می‌شود).`}
            </Text>
            <Pill small kind={b4 === 'on' ? 'outline' : undefined} title={b4 === 'loading' ? 'در حال دانلود…' : b4 === 'on' ? 'خاموش کردن' : 'دانلود و روشن کردن'}
              onPress={async () => {
                if (b4 === 'loading') return;
                const on = b4 !== 'on';
                setB4('loading');
                await setPhoneStylist(on);
                setB4(on ? 'on' : 'off');
              }} />
          </View>
        )}
        {cards === null && <ActivityIndicator />}
        {(Object.keys(AGENTS) as AgentId[]).map((id) => {
          const s = AGENTS[id], c = card(id);
          const rungs = ladder(id, TIER, { phone: phoneReady(id), laptop: !!c?.served, server: false });
          const where = rungs[0] === 'rules' ? (s.server && !s.laptop ? 'منتظر سرور GPU' : 'هنوز آماده نیست') : RUNG[rungs[0]];
          return (
            <View key={id} style={{ backgroundColor: '#fff', borderRadius: 14, padding: 12, gap: 6 }}>
              <Pressable onPress={() => TRY.includes(id) && setOpen(open === id ? null : id)} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600', textAlign: 'left' }}>{s.label}</Text>
                  <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                    {`${id}${c ? ` · v${c.version} · ${c.licence === 'research' ? 'نمونه‌ی پژوهشی' : c.licence}` : ''}`}
                  </Text>
                </View>
                <Text style={{ color: rungs[0] === 'rules' ? C.muted : C.ink, fontSize: 12.5 }}>{where}</Text>
              </Pressable>
              {c?.test && <Text style={{ color: C.muted, fontSize: 11.5, textAlign: 'left' }}>{'آزمون: ' + scores(c.test)}</Text>}
              {open === id && <Try id={id} />}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function Verdict({ callId, id, onDone }: { callId: string; id: AgentId; onDone: (s: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pill small title="درست بود" onPress={() => { void agentOutcome(callId, id, 'kept'); onDone('ثبت شد: درست'); }} />
      <Pill small kind="outline" title="اشتباه بود" onPress={() => { void agentOutcome(callId, id, 'edited'); onDone('ثبت شد: اشتباه'); }} />
    </View>
  );
}

function Try({ id }: { id: AgentId }) {
  const { s } = useStore();
  const [text, setText] = useState(id === 'b1-router' ? 'پنجشنبه عروسی دارم، یه تیپ بده ولی جین نباشه' : id === 'b9-moderation' ? 'چه ست قشنگی' : '');
  const [busy, setBusy] = useState(false), [res, setRes] = useState<{ callId: string; out: unknown; meta: string } | null>(null), [note, setNote] = useState('');
  const [pick, setPick] = useState<string[]>([]);
  const [body, setBody] = useState({ h: '170', w: '65', sizes: '4,6,8,10' });
  const go = async (input: Record<string, unknown>) => {
    setBusy(true); setRes(null); setNote('');
    try {
      const r = await runAgent(id, input);
      setRes({ callId: r.callId, out: r.output, meta: `${RUNG[r.ranOn]} · ${fa(r.ms)} میلی‌ثانیه · اطمینان ${fa(Math.round(r.confidence * 100))}٪ · ${r.model}` });
    } catch (e) { setNote((e as Error).message); }
    setBusy(false);
  };
  const photo = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled) go({ image: await photoData(r.assets[0].uri) });
  };
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      {id === 'a3-attributes' && <Pill small icon="image" title="انتخاب عکس یک لباس" onPress={photo} />}
      {(id === 'b1-router' || id === 'b9-moderation') && (
        <>
          <TextInput value={text} onChangeText={setText} multiline style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 10, textAlign: 'right', minHeight: 44 }} />
          <Pill small title="امتحان" onPress={() => go({ text })} />
        </>
      )}
      {id === 'b3-compat' && (
        <>
          <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>۲ تا ۶ لباس از کمدت انتخاب کن:</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {s.wardrobe.slice(0, 40).map((g) => (
              <Chip key={g.id} label={g.name} on={pick.includes(g.id)} onPress={() => setPick((p) => (p.includes(g.id) ? p.filter((x) => x !== g.id) : [...p, g.id].slice(-6)))} />
            ))}
          </View>
          <Pill small title="سنجش هماهنگی" onPress={() => go({ pieces: s.wardrobe.filter((g) => pick.includes(g.id)).map((g) => ({ category: g.category === 'accessory' && g.detail === 'jewelry' ? 'jewelry' : g.category, color: g.color })) })} />
        </>
      )}
      {id === 'b8-fit' && (
        <>
          {(['h', 'w', 'sizes'] as const).map((k) => (
            <TextInput key={k} value={body[k]} onChangeText={(v) => setBody((b) => ({ ...b, [k]: v }))} placeholder={{ h: 'قد (سانتی‌متر)', w: 'وزن (کیلو)', sizes: 'سایزها' }[k]}
              style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 8, textAlign: 'right' }} />
          ))}
          <Pill small title="کدام سایز؟" onPress={() => go({ height_cm: Number(body.h), weight_kg: Number(body.w), category: 'dress', sizes: body.sizes.split(/[,،\s]+/).filter(Boolean).map(Number) })} />
        </>
      )}
      {busy && <ActivityIndicator />}
      {res && (
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 11.5, color: C.muted, textAlign: 'left' }}>{res.meta}</Text>
          <Text style={{ textAlign: 'left' }}>{describe(id, res.out)}</Text>
          <Verdict callId={res.callId} id={id} onDone={setNote} />
        </View>
      )}
      {!!note && <Text style={{ color: C.muted, textAlign: 'left' }}>{note}</Text>}
    </View>
  );
}

// {"acc":0.9,"recall":{"fit":0.3}} → "acc ۹۰٪ · recall.fit ۳۰٪"
function scores(t: Record<string, unknown>, pre = ''): string {
  return Object.entries(t)
    .flatMap(([k, v]) => (typeof v === 'number' ? [`${pre}${k} ${fa(Math.round(v * 100))}٪`] : v && typeof v === 'object' && !Array.isArray(v) ? [scores(v as Record<string, unknown>, `${pre}${k}.`)] : []))
    .join(' · ');
}

function describe(id: AgentId, o: any): string {
  try {
    if (id === 'a3-attributes') {
      const cat = o.category.value === 'jewelry' ? 'زیورآلات' : o.category.value === 'not_clothing' ? 'لباس نیست' : CATEGORIES[o.category.value as keyof typeof CATEGORIES];
      return `دسته: ${cat} (${fa(Math.round(o.category.p * 100))}٪)\nرنگ: ${COLORS[o.color.value] ? colorLabel(o.color.value) : o.color.value} (${fa(Math.round(o.color.p * 100))}٪)\nفصل: ${o.season.value} · سبک: ${o.style.value} · نوع: ${o.type.value}`;
    }
    if (id === 'b1-router') return `درخواست: ${o.intent}\n${Object.entries(o.slots ?? {}).map(([k, v]) => `${k}: ${(v as string[]).join('، ')}`).join('\n')}`;
    if (id === 'b9-moderation') return o.label === 'ok' ? `مشکلی ندارد (${fa(Math.round((1 - o.p_offensive) * 100))}٪)` : `توهین‌آمیز (${fa(Math.round(o.p_offensive * 100))}٪) → برای بررسی`;
    if (id === 'b3-compat') return `هماهنگی: ${fa(Math.round(o.score * 100))}٪`;
    if (id === 'b8-fit') return `بهترین سایز: ${fa(o.best)}\n${o.sizes.map((r: any) => `${fa(r.size)}: اندازه ${fa(Math.round(r.fit * 100))}٪، کوچک ${fa(Math.round(r.small * 100))}٪، بزرگ ${fa(Math.round(r.large * 100))}٪`).join('\n')}`;
  } catch {}
  return JSON.stringify(o);
}
