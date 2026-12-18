// One shared look (?id=): pieces, comments, like, report, and "restyle with my closet".
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { fa, saveLook, uid } from '@poosha/core';
import { addWish } from '@poosha/core/wish';
import { noMatchText } from '@poosha/core/inspo';
import { audienceText, restyle, statusText, type Post } from '@poosha/core/social';
import { client, useStore } from '../src/store';
import { agentOutcome, runAgent } from '../src/agents';
import { Bar, ago, at } from '../src/social';
import { C, IconBtn, Pic, Pill } from '../src/ui';

export default function PostPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, up } = useStore();
  const [p, setP] = useState<Post | null>(null),
    [err, setErr] = useState('');
  const [text, setText] = useState(''),
    [mine, setMine] = useState<ReturnType<typeof restyle> | null>(null),
    [savedId, setSavedId] = useState<string>();
  const load = useCallback(
    () =>
      client.social
        .post(id)
        .then((x) => {
          setP(x);
          setErr('');
        })
        .catch((e) => setErr((e as Error).message)),
    [id],
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  const act = (f: () => Promise<unknown>, after: () => void = load) =>
    f()
      .then(after)
      .catch((e) => Alert.alert((e as Error).message));

  if (err)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <Bar title="لوک" />
        <Text style={{ padding: 20, textAlign: 'left' }}>{err}</Text>
      </SafeAreaView>
    );
  if (!p)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <Bar title="لوک" />
      </SafeAreaView>
    );
  const more = () =>
    Alert.alert(
      p.look.title,
      undefined,
      p.mine
        ? [
            {
              text: 'حذف این پست',
              style: 'destructive',
              onPress: () =>
                act(
                  () => client.social.remove(p.id),
                  () => router.back(),
                ),
            },
            { text: 'انصراف', style: 'cancel' },
          ]
        : [
            {
              text: 'گزارش این پست',
              onPress: () =>
                act(
                  () => client.social.report('post', p.id, 'نامناسب'),
                  () => Alert.alert('گزارش ثبت شد؛ بررسی می‌شود.'),
                ),
            },
            {
              text: 'مسدود کردن ' + at(p.by.handle),
              style: 'destructive',
              onPress: () =>
                act(
                  () => client.social.block(p.by.handle, true),
                  () => router.back(),
                ),
            },
            { text: 'انصراف', style: 'cancel' },
          ],
    );
  const saveRestyle = () => {
    if (!mine?.ids.length) return;
    const look = {
      id: uid(),
      ids: mine.ids,
      title: `به سبک ${at(p.by.handle)}`,
      reason: 'بازسازی با کمد خودم',
      occasion: (p.look.occasion || 'daily') as never,
      source: 'manual' as const,
      createdAt: '',
    };
    up((x) => saveLook(x, look));
    setSavedId(look.id);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar title="لوک" right={<IconBtn n="more" label="بیشتر" onPress={more} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 30 }}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable onPress={() => router.push({ pathname: '/u', params: { h: p.by.handle } })}>
            <Text style={{ fontWeight: '700', textAlign: 'left' }}>{p.by.name || at(p.by.handle)}</Text>
            <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
              {at(p.by.handle)} · {ago(p.created)}
              {p.place ? ` · ${p.place}` : ''} · {audienceText(p.audience)}
            </Text>
          </Pressable>
          <Text style={{ fontSize: 18, fontWeight: '700', textAlign: 'left' }}>{p.look.title}</Text>
          {p.status !== 'ok' && <Text style={{ color: C.warn, textAlign: 'left' }}>{statusText[p.status]}</Text>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {p.look.pieces.map((g, i) => (
              <View key={i} style={{ width: '31%' }}>
                <Pic g={{ ...g, image: g.image ?? undefined }} w="100%" h={120} radius={12} />
                <Text numberOfLines={1} style={{ fontSize: 11.5, textAlign: 'center' }}>
                  ‌{g.name}
                </Text>
                <Pill
                  small
                  kind="outline"
                  title="آرزوها"
                  onPress={() => {
                    const id = 'post:' + p.id + ':' + i;
                    up((x) =>
                      addWish(x, {
                        id,
                        name: g.name,
                        category: g.category,
                        color: g.color,
                        image: g.image ?? undefined,
                        occasions: ['daily'],
                      }),
                    );
                    router.push({ pathname: '/wishlist', params: { id } });
                  }}
                />
              </View>
            ))}
          </View>
          {p.caption ? <Text style={{ textAlign: 'left' }}>{p.caption}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <IconBtn
              n="heart"
              label="پسندیدن"
              on={p.liked}
              onPress={() => {
                setP({ ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) });
                client.social.like(p.id, !p.liked).catch(load);
              }}
            />
            <Text style={{ color: C.muted }}>{fa(p.likes)} پسند</Text>
          </View>

          {!p.mine && (
            <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 12, gap: 8 }}>
              <Text style={{ fontWeight: '700', textAlign: 'left' }}>با کمد خودم بسازم</Text>
              {!mine ? (
                <Pill small title="بازسازی این لوک" onPress={() => setMine(restyle(p.look, s.wardrobe))} />
              ) : (
                <>
                  {mine.matches.map((m, i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Pic g={m.best ?? { category: m.piece.category, color: m.piece.color }} w={44} h={52} radius={8} />
                      <Text style={{ flex: 1, fontSize: 12.5, textAlign: 'left', color: m.best ? C.ink : C.muted }}>
                        {m.best ? `${m.best.name}${m.quality === 'close' ? ' · رنگ نزدیک' : ''}` : noMatchText(m)}
                      </Text>
                    </View>
                  ))}
                  {mine.missing.length > 0 && (
                    <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                      برای کامل شدن کم دارد: {mine.missing.join('، ')}
                    </Text>
                  )}
                  {mine.ids.length ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pill
                        small
                        title={savedId ? 'در دفتر من ذخیره شد' : 'ذخیره در دفتر من'}
                        disabled={!!savedId}
                        onPress={saveRestyle}
                      />
                      {savedId && (
                        <Pill
                          small
                          kind="outline"
                          title="هم‌رسانی بازسازی"
                          onPress={() => router.push({ pathname: '/share', params: { look: savedId, restyleOf: p.id } })}
                        />
                      )}
                    </View>
                  ) : (
                    <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                      هیچ تکه‌ی مشابهی در کمدت نیست.
                    </Text>
                  )}
                </>
              )}
            </View>
          )}

          <Text style={{ fontWeight: '700', textAlign: 'left' }}>نظرها · {fa(p.commentList?.length ?? 0)}</Text>
          {(p.commentList ?? []).map((c) => (
            <Pressable
              key={c.id}
              onLongPress={() =>
                Alert.alert('نظر', c.text, [
                  ...(c.canDelete
                    ? [
                        {
                          text: 'حذف',
                          style: 'destructive' as const,
                          onPress: () => act(() => client.social.deleteComment(c.id)),
                        },
                      ]
                    : []),
                  ...(!c.mine
                    ? [
                        {
                          text: 'گزارش',
                          onPress: () =>
                            act(
                              () => client.social.report('comment', c.id, 'نامناسب'),
                              () => Alert.alert('گزارش ثبت شد'),
                            ),
                        },
                      ]
                    : []),
                  { text: 'انصراف', style: 'cancel' as const },
                ])
              }
              style={{ backgroundColor: '#fff', borderRadius: 12, padding: 10 }}
            >
              <Text style={{ fontWeight: '600', fontSize: 12.5, textAlign: 'left' }}>
                {c.by.name || at(c.by.handle)}{' '}
                <Text style={{ color: C.muted, fontWeight: '400' }}>· {ago(c.created)}</Text>
              </Text>
              <Text style={{ textAlign: 'left' }}>{c.text}</Text>
            </Pressable>
          ))}
          <Text style={{ color: C.muted, fontSize: 11.5, textAlign: 'left' }}>برای حذف یا گزارش، روی نظر نگه دار.</Text>
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8, padding: 10, backgroundColor: '#fff', alignItems: 'center' }}>
          <TextInput
            value={text}
            onChangeText={setText}
            maxLength={500}
            placeholder="نظرت را بنویس"
            style={{ flex: 1, backgroundColor: C.bg, borderRadius: 12, padding: 10, textAlign: 'right' }}
          />
          <IconBtn
            n="send"
            label="فرستادن"
            onPress={async () => {
              if (!text.trim()) return;
              const post = () =>
                act(
                  () => client.social.comment(p.id, text),
                  () => {
                    setText('');
                    load();
                  },
                );
              // B9 text check, on the phone when it can: a likely insult asks first; the server's own filter still applies.
              const r = await runAgent<{ label: string; p_offensive: number }>('b9-moderation', { text }).catch(() => null);
              if (r?.output.label !== 'offensive') return post();
              if (Platform.OS === 'web') {
                const send = window.confirm('این نظر ممکن است توهین‌آمیز باشد. باز هم بفرستم؟');
                void agentOutcome(r.callId, 'b9-moderation', send ? 'deleted' : 'kept');
                return send ? post() : undefined;
              }
              Alert.alert('این نظر ممکن است توهین‌آمیز باشد', 'می‌خواهی قبل از فرستادن ویرایشش کنی؟', [
                { text: 'ویرایش', style: 'cancel', onPress: () => void agentOutcome(r.callId, 'b9-moderation', 'kept') },
                { text: 'بفرست', onPress: () => { void agentOutcome(r.callId, 'b9-moderation', 'deleted'); post(); } },
              ]);
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
