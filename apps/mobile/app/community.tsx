// Community home on the phone: feed of people you follow, the weekly Top 100, and finding people.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { fa } from '@poosha/core';
import type { Card, Post } from '@poosha/core/social';
import { client, useStore } from '../src/store';
import { Bar, PostCard, at, toggleLike } from '../src/social';
import { C, Chip, IconBtn, Pill } from '../src/ui';

type Tab = 'feed' | 'top' | 'people';

export default function Community() {
  const { user } = useStore();
  const params = useLocalSearchParams<{ q?: string }>();
  const [tab, setTab] = useState<Tab>(params.q ? 'people' : 'feed');
  const [posts, setPosts] = useState<Post[]>([]);
  const [me, setMe] = useState<{ handle: string; requests: number } | null>(null);
  const [q, setQ] = useState(params.q ?? ''),
    [people, setPeople] = useState<Card[]>([]);
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState('');

  const load = useCallback(
    async (t: Tab = tab) => {
      if (!user) return;
      setBusy(true);
      setErr('');
      try {
        setMe(await client.social.me());
        if (t === 'people' && params.q) setPeople((await client.social.search(params.q)).people);
        if (t !== 'people') setPosts((await (t === 'feed' ? client.social.feed() : client.social.top())).posts);
      } catch (e) {
        setErr((e as Error).message);
      }
      setBusy(false);
    },
    [tab, user],
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const like = (p: Post) => {
    setPosts((l) => toggleLike(l, p.id));
    client.social.like(p.id, !p.liked).catch(() => setPosts((l) => toggleLike(l, p.id)));
  };
  const search = async (t: string) => {
    setQ(t);
    if (t.trim().length >= 2)
      client.social
        .search(t)
        .then((r) => setPeople(r.people))
        .catch(() => {});
    else setPeople([]);
  };

  if (!user)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <Bar title="جامعه" />
        <View style={{ padding: 20, gap: 12 }}>
          <Text style={{ textAlign: 'left' }}>
            برای دیدن و هم‌رسانی لوک‌ها وارد شو. تا وقتی خودت لوکی را هم‌رسانی نکنی، چیزی از تو دیده نمی‌شود.
          </Text>
          <Pill title="ورود / ثبت‌نام" onPress={() => router.push('/sign-in')} />
        </View>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar
        title="جامعه"
        right={
          me ? (
            <IconBtn
              n="me"
              label="پروفایل من"
              onPress={() => router.push({ pathname: '/u', params: { h: me.handle } })}
            />
          ) : undefined
        }
      />
      <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingTop: 8 }}>
        <Chip
          label="دنبال‌شده‌ها"
          on={tab === 'feed'}
          onPress={() => {
            setTab('feed');
            load('feed');
          }}
        />
        <Chip
          label="برترین‌های هفته"
          on={tab === 'top'}
          onPress={() => {
            setTab('top');
            load('top');
          }}
        />
        <Chip label="افراد" on={tab === 'people'} onPress={() => setTab('people')} />
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={() => load()} />}
        keyboardShouldPersistTaps="handled"
      >
        {me && me.requests > 0 && (
          <Pressable
            onPress={() => router.push({ pathname: '/u', params: { h: me.handle } })}
            style={{ backgroundColor: '#fff', borderRadius: 14, padding: 12 }}
          >
            <Text style={{ textAlign: 'left', fontWeight: '600' }}>{fa(me.requests)} درخواست دنبال کردن منتظر توست</Text>
          </Pressable>
        )}
        {err ? <Text style={{ color: C.warn, textAlign: 'left' }}>{err}</Text> : null}
        {tab === 'people' ? (
          <>
            <TextInput
              value={q}
              onChangeText={search}
              autoCapitalize="none"
              placeholder="نام کاربری یا نام"
              style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, textAlign: 'right' }}
            />
            <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
              پروفایل‌های خصوصی فقط با نام کاربری دقیق پیدا می‌شوند.
            </Text>
            {people.map((p) => (
              <Pressable
                key={p.handle}
                onPress={() => router.push({ pathname: '/u', params: { h: p.handle } })}
                style={{ backgroundColor: '#fff', borderRadius: 14, padding: 12 }}
              >
                <Text style={{ fontWeight: '600', textAlign: 'left' }}>{p.name || at(p.handle)}</Text>
                <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                  {at(p.handle)} · {p.public ? 'عمومی' : 'خصوصی'}
                </Text>
              </Pressable>
            ))}
          </>
        ) : busy && !posts.length ? (
          <ActivityIndicator />
        ) : posts.length ? (
          posts.map((p, i) => (
            <PostCard key={p.id} p={p} rank={tab === 'top' ? i + 1 : undefined} onLike={() => like(p)} />
          ))
        ) : (
          <Text style={{ color: C.muted, textAlign: 'left' }}>
            {tab === 'feed'
              ? 'هنوز چیزی نیست. کسی را دنبال کن یا از دفتر من یک لوک هم‌رسانی کن.'
              : 'این هفته هنوز لوک عمومی پسندیده‌شده‌ای نیست.'}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
