import { LinearGradient } from 'expo-linear-gradient';
import { useFrame, Circle, shadow, center } from '../../src/frame';
// Stylist as a chat: each message refines the previous request (@poosha/core/chat). History stays on this phone.
import { useEffect, useRef, useState } from 'react';
import { Picker, openStudio, pieces } from '../../src/studio';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Text } from '../../src/type';

import { inferOccasion, lookKey, OCCASIONS, markWorn, planLook, saveLook, today, uid, type Occasion } from '@poosha/core';

/** B1's occasion words that the app's occasions name differently. */
const B1_OCC: [RegExp, Occasion][] = [
  [/دانشگاه|کلاس|university/i, 'daily'],
  [/شام|قرار|dinner|date/i, 'party'],
  [/ختم|ترحیم|funeral/i, 'formal'],
  [/برانچ|صبحانه|brunch/i, 'cafe'],
];
import { followUp, hasOccasion, historyNote, keepChat, replyFor, type ChatTurn } from '@poosha/core/chat';
import { phoneReady, runAgent } from '../../src/agents';
import { client, useStore } from '../../src/store';
import { Btn, C, Chip, Icon, IconBtn, LookCard, st } from '../../src/ui';

const PROMPTS = [
  'برای جلسه کاری فردا، بدون جین',
  'یک استایل راحت برای کافه با دوستان',
  'برای مهمانی شب',
  'برای سفر سه‌روزه',
];
const FOLLOWS = ['یکی دیگر', 'کفش را عوض کن', 'بدون جین', 'از اول'];

export default function Stylist() {
  const { s, up, user } = useStore();
  const [picking, setPicking] = useState(false);
  const all = pieces(s),
    byId = (id: string) => all.find((g) => g.id === id);
  const [shopping, setShopping] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const { lock } = useLocalSearchParams<{ lock?: string }>();
  const [locks, setLocks] = useState<string[]>([]);
  useEffect(() => {
    if (lock) {
      setLocks(lock.split(',').filter((id) => byId(id)));
      router.setParams({ lock: '' });
    }
  }, [lock]);
  const chat = s.chat ?? [];
  const last = [...chat].reverse().find((t) => t.role === 'stylist');
  const scroll = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);

  const send = async (t = text) => {
    if (!t.trim() || busy) return;
    const f = followUp(t, last?.req, last?.result?.ok ? last.result.looks : [], all);
    // B1 request router (phone, else laptop): finds occasions the keyword rules do not know (university, dinner, a date…).
    if (!hasOccasion(t)) {
      const r = await runAgent<{ intent: string; slots: Record<string, string[]> }>('b1-router', { text: t }).catch(() => null);
      const said = r?.output.slots?.occasion?.[0];
      if (r && said && r.output.intent === 'style_request') {
        const o = B1_OCC.find(([re]) => re.test(said))?.[1] ?? inferOccasion(said);
        f.req.occasion = o;
      }
    }
    if (locks.length) {
      f.req.locked = [...new Set([...f.req.locked, ...locks])];
      f.req.excluded = f.req.excluded.filter((x) => !locks.includes(x));
      setLocks([]);
    }
    const me: ChatTurn = { id: uid(), role: 'user', text: t.trim(), at: Date.now() };
    up((x) => ({ ...x, chat: keepChat([...(x.chat ?? []), me]) }));
    setText('');
    setBusy(true);
    const taste = { items: {}, pairs: {}, ...s.profile.taste, hidden: [...(s.profile.taste?.hidden ?? []), ...f.seen] };
    try {
      const res = await client.ai.style(
        all.filter((g) => shopping || !g.id.startsWith('wish:') || f.req.locked.includes(g.id)),
        { ...f.req, note: historyNote([...chat, me]) },
        3,
        { taste },
        // B4 on this phone when the user turned it on (Agents screen); logged like every agent call
        phoneReady('b4-stylist') ? async (p) => (await runAgent<{ text: string }>('b4-stylist', p)).output.text : undefined,
      );
      const reply: ChatTurn = {
        id: uid(),
        role: 'stylist',
        text: replyFor(f, res, byId, OCCASIONS[f.req.occasion].label),
        at: Date.now(),
        req: f.req,
        result: res,
      };
      up((x) => ({ ...x, chat: keepChat([...(x.chat ?? []), reply]) }));
    } finally {
      setBusy(false);
    }
  };
  const drop = (kind: 'locked' | 'excluded', id: string) =>
    up((x) => {
      const c = [...(x.chat ?? [])];
      const i = c.map((t) => t.role).lastIndexOf('stylist');
      if (i < 0) return x;
      c[i] = { ...c[i], req: { ...c[i].req!, [kind]: c[i].req![kind].filter((y) => y !== id) } };
      return { ...x, chat: c };
    });
  const lockIds = [...new Set([...(last?.req?.locked ?? []), ...locks])],
    exIds = last?.req?.excluded ?? [];

  const { dir, t: label, top, bottom } = useFrame(),
    [hint, show] = useState(false),
    [voice, voiceHint] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const prompt = label('Help me put together a work outfit from my closet.', PROMPTS[0]);
  return (
    <LinearGradient
      colors={['#f5f5f5', '#dae6f0', '#f2f2f2', '#f2f2f2']}
      locations={[0, 0.3, 0.56, 1]}
      style={{ flex: 1, direction: dir, paddingTop: top }}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[st.row, { paddingHorizontal: 18, paddingTop: 6, justifyContent: 'space-between' }]}>
          <Circle icon="close" label={label('Close', 'بستن')} onPress={() => router.navigate('/')} />
          {!!chat.length && (
            <Text
              onPress={() => {
                setLocks([]);
                setShopping(false);
                up((x) => ({ ...x, chat: [] }));
              }}
            >
              {label('New chat', 'گفتگوی تازه')}
            </Text>
          )}
        </View>
        {!chat.length ? (
          <View style={[center, { flex: 1, paddingBottom: 16 }]}>
            <Text style={{ fontSize: 20, textAlign: 'center', lineHeight: 28 }}>
              {label(
                'Good ' +
                  (new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'),
                'سلام',
              )}
              {s.profile.name ? ', ' + s.profile.name.split(' ')[0] : ''}
              {'\n'}
              {label('How can I style you?', 'چه استایلی می‌خواهی؟')}
            </Text>
          </View>
        ) : (
          <ScrollView
            ref={scroll as never}
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
            contentContainerStyle={{ padding: 16, gap: 12 }}
            keyboardShouldPersistTaps="handled"
          >
            {chat.map((t) =>
              t.role === 'user' ? (
                <View
                  key={t.id}
                  style={{
                    alignSelf: 'flex-start',
                    maxWidth: '88%',
                    backgroundColor: C.ink,
                    borderRadius: 18,
                    paddingVertical: 9,
                    paddingHorizontal: 14,
                  }}
                >
                  <Text style={{ color: '#fff', fontSize: 14, textAlign: 'left' }}>{t.text}</Text>
                </View>
              ) : (
                <View key={t.id} style={{ backgroundColor: '#fff', borderRadius: 18, padding: 12, gap: 8 }}>
                  <Text style={{ fontSize: 14, textAlign: 'left' }}>{t.text}</Text>
                  {t.result?.ok &&
                    t.result.looks.map((l) => (
                      <LookCard key={l.id} look={l} byId={byId}>
                        <Btn title="ویرایش و پرو" onPress={() => openStudio(l.ids, { occasion: l.occasion })} />
                        {!l.ids.some((id) => id.startsWith('wish:') || !byId(id)) && (
                          <>
                            <Btn
                              title={s.saved.some((a) => lookKey(a.ids) === lookKey(l.ids)) ? 'ذخیره شد' : 'ذخیره'}
                              onPress={() => up((x) => saveLook(x, l))}
                            />
                            <Btn
                              title={
                                s.plan.some((a) => a.date === today() && lookKey(a.ids) === lookKey(l.ids))
                                  ? 'در تقویم'
                                  : 'برای امروز'
                              }
                              kind="ghost"
                              onPress={() => up((x) => planLook(x, today(), l.ids, l.title))}
                            />
                            <Btn title="پوشیدم" kind="ghost" onPress={() => up((x) => markWorn(x, l.ids))} />
                          </>
                        )}
                      </LookCard>
                    ))}
                  {t.result?.ok && (
                    <Text style={{ fontSize: 11.5, color: C.muted, textAlign: 'left' }}>
                      {t.result.source === 'ai' ? `هوش مصنوعی${t.result.onPhone ? ' روی گوشی' : ''} · شناسه‌ها بررسی شد` : 'قواعد محلی'}
                    </Text>
                  )}
                </View>
              ),
            )}
            {busy && (
              <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 14 }}>
                <ActivityIndicator color={C.ink} />
              </View>
            )}
          </ScrollView>
        )}
        <View style={{ paddingHorizontal: 12, paddingBottom: bottom + 6, gap: 8 }}>
          {hint && (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 12, color: '#555' }}>
                {user
                  ? label('Local rules or your configured model', 'قواعد محلی یا مدل شما')
                  : label('On-device styling rules', 'قواعد محلی')}
              </Text>
              <View style={st.wrap}>
                {PROMPTS.map((p) => (
                  <Chip
                    key={p}
                    label={p}
                    onPress={() => {
                      show(false);
                      send(p);
                    }}
                  />
                ))}
              </View>
              <View style={st.row}>
                <Chip
                  label={label('Include wishlist', 'با آرزوها')}
                  on={shopping}
                  onPress={() => setShopping(!shopping)}
                />
                <Chip label={label('Inspiration photo', 'عکس الهام')} onPress={() => router.push('/inspiration')} />
              </View>
            </View>
          )}
          {voice && (
            <Text style={{ fontSize: 12, textAlign: 'center' }}>
              {label('Tap the microphone on your keyboard to dictate.', 'از میکروفون صفحه‌کلید استفاده کن.')}
            </Text>
          )}
          {(lockIds.length > 0 || exIds.length > 0) && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {lockIds.map((id) => (
                <Chip
                  key={id}
                  label={`🔒 ${byId(id)?.name ?? ''} ×`}
                  onPress={() => (locks.includes(id) ? setLocks(locks.filter((x) => x !== id)) : drop('locked', id))}
                />
              ))}
              {exIds.map((id) => (
                <Chip key={id} label={`🚫 ${byId(id)?.name ?? ''} ×`} onPress={() => drop('excluded', id)} />
              ))}
            </ScrollView>
          )}
          {chat.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {FOLLOWS.map((p) => (
                <Chip key={p} label={p} onPress={() => send(p)} />
              ))}
            </ScrollView>
          )}

          <View style={[shadow, { backgroundColor: '#fff', borderRadius: 22, padding: 10, gap: 10 }]}>
            <TextInput
              ref={input}
              style={{
                fontSize: 15,
                fontFamily: dir === 'rtl' ? 'Vazir' : 'Inter',
                height: 40,
                paddingHorizontal: 3,
                outlineWidth: 0,
                textAlign: dir === 'rtl' ? 'right' : 'left',
              }}
              value={text}
              onChangeText={setText}
              placeholderTextColor={chat.length ? '#999' : '#111'}
              placeholder={chat.length ? label('Ask Poosha…', 'از پوشا بپرس…') : prompt}
              onSubmitEditing={() => send(text.trim() || prompt)}
              returnKeyType="send"
            />
            <View style={[st.row, { gap: 7 }]}>
              <IconBtn
                n="image"
                size={36}
                bg={C.panel}
                label={label('Inspiration photo', 'عکس الهام')}
                onPress={() => router.push('/inspiration')}
              />
              <IconBtn
                n="closet"
                size={36}
                bg={C.panel}
                label={label('Pick items', 'انتخاب لباس')}
                onPress={() => setPicking(true)}
              />
              <Pressable
                onPress={() => show(!hint)}
                style={{ flex: 1, height: 34, justifyContent: 'center', alignItems: 'center' }}
              >
                <Icon n="more" c="#999" s={19} />
              </Pressable>
              <IconBtn
                n="mic"
                size={36}
                bg={C.panel}
                label="Dictate"
                onPress={() => {
                  voiceHint(!voice);
                  input.current?.focus();
                }}
              />
              <Circle
                size={36}
                icon="send"
                raised={false}
                black
                label={label('Send', 'بفرست')}
                onPress={() => send(text.trim() || prompt)}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
      {picking && (
        <Picker
          selected={lockIds.filter((id) => byId(id))}
          onClose={() => setPicking(false)}
          onDone={(ids) => {
            lockIds.filter((id) => !ids.includes(id)).forEach((id) => drop('locked', id));
            setLocks(ids);
            setPicking(false);
          }}
        />
      )}
    </LinearGradient>
  );
}
