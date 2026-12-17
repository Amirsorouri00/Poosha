// Stylist as a chat: each message refines the previous request (@poosha/core/chat). History stays on this phone.
import { useEffect, useRef, useState } from 'react';
import { Picker, openStudio, pieces } from '../../src/studio';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { lookKey, OCCASIONS, markWorn, planLook, saveLook, today, uid } from '@poosha/core';
import { followUp, historyNote, keepChat, replyFor, type ChatTurn } from '@poosha/core/chat';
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 10 }}>
          <IconBtn n="back" label="امروز" onPress={() => router.navigate('/')} />
          <Text style={[st.h1, { flex: 1 }]}>استایلیست</Text>
          {chat.length > 0 && (
            <Text
              onPress={() => {
                setLocks([]);
                setShopping(false);
                up((x) => ({ ...x, chat: [] }));
              }}
              style={{ fontSize: 13, textDecorationLine: 'underline', color: '#444' }}
            >
              گفتگوی تازه
            </Text>
          )}
        </View>
        <ScrollView
          ref={scroll as never}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 10 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={st.muted}>
            {user
              ? 'اگر مدل سرور فعال باشد از آن استفاده می‌شود؛ وگرنه قواعد محلی.'
              : 'حالت قواعد محلی. برای هوش مصنوعی وارد حساب شو.'}{' '}
            هر پیام، پیشنهاد قبلی را دقیق‌تر می‌کند. برای گفتن درخواستت از میکروفون صفحه‌کلید استفاده کن.
          </Text>
          <View style={st.wrap}>
            <Chip label="از کمد" on={!shopping} onPress={() => setShopping(false)} />
            <Chip label="با آرزوها" on={shopping} onPress={() => setShopping(true)} />
          </View>
          {shopping && (
            <Text style={st.muted} onPress={() => router.push('/wishlist')}>
              از آرزوها هم پیشنهاد می‌دهم. برای دیدن یا افزودن تکه بزن.
            </Text>
          )}
          {!chat.length && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
              {PROMPTS.map((p) => (
                <Chip key={p} label={p} onPress={() => send(p)} />
              ))}
            </View>
          )}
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
                    {t.result.source === 'ai' ? 'هوش مصنوعی · شناسه‌ها بررسی شد' : 'قواعد محلی'}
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
        <View style={{ paddingHorizontal: 12, paddingBottom: 22, gap: 6 }}>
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
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#fff',
              borderRadius: 26,
              paddingHorizontal: 6,
              paddingVertical: 4,
            }}
          >
            <IconBtn n="closet" label="انتخاب لباس" onPress={() => setPicking(true)} />
            <IconBtn n="image" label="عکس الهام" onPress={() => router.navigate('/discover')} />
            <TextInput
              style={{ flex: 1, padding: 10, textAlign: 'right', fontSize: 15 }}
              value={text}
              onChangeText={setText}
              placeholder={chat.length ? 'مثلاً: همین کت را نگه دار' : 'امروز کجا می‌روی؟'}
              onSubmitEditing={() => send()}
              returnKeyType="send"
            />
            <Pressable
              accessibilityLabel="بفرست"
              disabled={busy || !text.trim()}
              onPress={() => send()}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: text.trim() ? C.ink : C.soft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View style={{ transform: [{ scaleX: -1 }] }}>
                <Icon n="send" s={18} c={text.trim() ? '#fff' : C.muted} />
              </View>
            </Pressable>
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
    </SafeAreaView>
  );
}
