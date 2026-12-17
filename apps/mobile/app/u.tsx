// A community profile (?h=handle). Your own: edit, privacy, follow requests, blocked people, moderation queue.
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { fa } from '@poosha/core';
import { HANDLE, type Card, type Post, type ProfileView } from '@poosha/core/social';
import { client } from '../src/store';
import { Bar, PostCard, at, toggleLike } from '../src/social';
import { C, IconBtn, Pill } from '../src/ui';

const input = { backgroundColor: '#fff', borderRadius: 12, padding: 12, textAlign: 'right' as const };

export default function ProfilePage() {
  const { h } = useLocalSearchParams<{ h: string }>();
  const [p, setP] = useState<ProfileView | null>(null),
    [err, setErr] = useState('');
  const [edit, setEdit] = useState(false),
    [form, setForm] = useState({ handle: '', name: '', bio: '' });
  const [requests, setRequests] = useState<Card[]>([]),
    [blocked, setBlocked] = useState<Card[]>([]),
    [mod, setMod] = useState(false);
  const load = useCallback(
    async (handle = h) => {
      try {
        const v = await client.social.profile(handle);
        setP(v);
        setErr('');
        if (v.me) {
          const [r, b, m] = await Promise.all([client.social.requests(), client.social.blocks(), client.social.me()]);
          setRequests(r.requests);
          setBlocked(b.people);
          setMod(m.moderator);
        }
      } catch (e) {
        setErr((e as Error).message);
      }
    },
    [h],
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  const act = (f: () => Promise<unknown>, after: () => unknown = () => load()) =>
    f()
      .then(after)
      .catch((e) => Alert.alert((e as Error).message));
  const like = (x: Post) => {
    setP((v) => v && { ...v, posts: toggleLike(v.posts, x.id) });
    client.social.like(x.id, !x.liked).catch(() => load());
  };
  const more = () =>
    p &&
    Alert.alert(at(p.handle), undefined, [
      {
        text: 'گزارش این حساب',
        onPress: () =>
          act(
            () => client.social.report('user', p.handle, 'گزارش از پروفایل'),
            () => Alert.alert('گزارش ثبت شد'),
          ),
      },
      ...(p.followsMe
        ? [{ text: 'حذف از دنبال‌کننده‌ها', onPress: () => act(() => client.social.removeFollower(p.handle)) }]
        : []),
      {
        text: 'مسدود کردن',
        style: 'destructive' as const,
        onPress: () =>
          act(
            () => client.social.block(p.handle, true),
            () => router.back(),
          ),
      },
      { text: 'انصراف', style: 'cancel' as const },
    ]);

  if (err)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <Bar title="پروفایل" />
        <Text style={{ padding: 20, textAlign: 'left' }}>{err}</Text>
      </SafeAreaView>
    );
  if (!p)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <Bar title="پروفایل" />
      </SafeAreaView>
    );
  const okHandle = HANDLE.test(form.handle);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar title={at(p.handle)} right={p.me ? undefined : <IconBtn n="more" label="بیشتر" onPress={more} />} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 20, fontWeight: '700', textAlign: 'left' }}>{p.name || at(p.handle)}</Text>
        {p.bio ? <Text style={{ textAlign: 'left' }}>{p.bio}</Text> : null}
        <Text style={{ color: C.muted, textAlign: 'left' }}>
          {fa(p.followers)} دنبال‌کننده · {fa(p.following)} دنبال‌شده · {p.public ? 'پروفایل عمومی' : 'پروفایل خصوصی'}
        </Text>
        {!p.me && (
          <Pill
            title={
              p.follow === 'following'
                ? 'دنبال می‌کنی · لغو'
                : p.follow === 'requested'
                  ? 'درخواست فرستاده شد · لغو'
                  : 'دنبال کردن'
            }
            kind={p.follow === 'none' ? 'black' : 'outline'}
            onPress={() =>
              act(() => (p.follow === 'none' ? client.social.follow(p.handle) : client.social.unfollow(p.handle)))
            }
          />
        )}

        {p.me && (
          <>
            {edit ? (
              <View style={{ gap: 8 }}>
                <TextInput
                  value={form.handle}
                  onChangeText={(t) => setForm({ ...form, handle: t.trim().toLowerCase() })}
                  autoCapitalize="none"
                  placeholder="نام کاربری (انگلیسی)"
                  style={[input, { textAlign: 'left' }]}
                />
                {!okHandle && (
                  <Text style={{ color: C.warn, fontSize: 12, textAlign: 'left' }}>
                    ۳ تا ۲۴ حرف انگلیسی کوچک، عدد، نقطه یا _
                  </Text>
                )}
                <TextInput
                  value={form.name}
                  onChangeText={(t) => setForm({ ...form, name: t })}
                  maxLength={60}
                  placeholder="نام نمایشی"
                  style={input}
                />
                <TextInput
                  value={form.bio}
                  onChangeText={(t) => setForm({ ...form, bio: t })}
                  maxLength={160}
                  placeholder="درباره‌ی من"
                  multiline
                  style={input}
                />
                <Pill
                  title="ذخیره"
                  disabled={!okHandle}
                  onPress={() =>
                    act(
                      () => client.social.updateMe(form),
                      () => {
                        setEdit(false);
                        router.setParams({ h: form.handle });
                        load(form.handle);
                      },
                    )
                  }
                />
              </View>
            ) : (
              <Pill
                small
                kind="outline"
                title="ویرایش پروفایل"
                onPress={() => {
                  setForm({ handle: p.handle, name: p.name, bio: p.bio });
                  setEdit(true);
                }}
              />
            )}
            <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 12, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ flex: 1, fontWeight: '600', textAlign: 'left' }}>پروفایل عمومی</Text>
                <Switch
                  value={p.public}
                  onValueChange={(v) => {
                    act(() => client.social.updateMe({ public: v }));
                  }}
                />
              </View>
              <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                {p.public
                  ? 'همه می‌توانند پروفایل و لوک‌هایی را که «عمومی» هم‌رسانی می‌کنی ببینند و بدون درخواست دنبالت کنند. کمد و آواتار تو هیچ‌وقت دیده نمی‌شود.'
                  : 'فقط دنبال‌کننده‌هایی که تأیید کرده‌ای لوک‌هایت را می‌بینند. کمد و آواتار تو هیچ‌وقت دیده نمی‌شود.'}
              </Text>
            </View>
            {requests.length > 0 && (
              <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 12, gap: 8 }}>
                <Text style={{ fontWeight: '600', textAlign: 'left' }}>درخواست‌های دنبال کردن</Text>
                {requests.map((r) => (
                  <View key={r.handle} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Pressable
                      style={{ flex: 1 }}
                      onPress={() => router.push({ pathname: '/u', params: { h: r.handle } })}
                    >
                      <Text style={{ textAlign: 'left' }}>
                        {r.name || at(r.handle)} · {at(r.handle)}
                      </Text>
                    </Pressable>
                    <Pill small title="تأیید" onPress={() => act(() => client.social.answer(r.handle, true))} />
                    <Pill
                      small
                      kind="outline"
                      title="رد"
                      onPress={() => act(() => client.social.answer(r.handle, false))}
                    />
                  </View>
                ))}
              </View>
            )}
            {blocked.length > 0 && (
              <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 12, gap: 8 }}>
                <Text style={{ fontWeight: '600', textAlign: 'left' }}>مسدودشده‌ها</Text>
                {blocked.map((b) => (
                  <View key={b.handle} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ flex: 1, textAlign: 'left' }}>{at(b.handle)}</Text>
                    <Pill
                      small
                      kind="outline"
                      title="رفع مسدودی"
                      onPress={() => act(() => client.social.block(b.handle, false))}
                    />
                  </View>
                ))}
              </View>
            )}
            {mod && <Pill small kind="outline" title="صف بررسی (ناظر)" onPress={() => router.push('/moderation')} />}
            <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
              برای هم‌رسانی، از دفتر من روی دکمه‌ی ارسال یک لوک بزن.
            </Text>
          </>
        )}

        {p.locked ? (
          <Text style={{ color: C.muted, textAlign: 'left' }}>
            این پروفایل خصوصی است. بعد از تأیید درخواستت، لوک‌هایش را می‌بینی.
          </Text>
        ) : p.posts.length ? (
          p.posts.map((x) => <PostCard key={x.id} p={x} onLike={() => like(x)} />)
        ) : (
          <Text style={{ color: C.muted, textAlign: 'left' }}>هنوز لوکی هم‌رسانی نشده.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
