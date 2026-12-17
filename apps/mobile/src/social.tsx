// Community building blocks on the phone: a post card and a page header.
import { Pressable, View } from 'react-native';
import { Text } from './type';
import { router } from 'expo-router';
import { fa } from '@poosha/core';
import { audienceText, statusText, type Post } from '@poosha/core/social';
import { C, IconBtn, Pic } from './ui';

export const at = (h: string) => '@' + h;
export const ago = (t: number) => {
  const m = Math.max(1, Math.round((Date.now() / 1000 - t) / 60));
  return m < 60
    ? `${fa(m)} دقیقه پیش`
    : m < 1440
      ? `${fa(Math.round(m / 60))} ساعت پیش`
      : `${fa(Math.round(m / 1440))} روز پیش`;
};

export function Bar({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
        backgroundColor: '#fff',
      }}
    >
      <IconBtn n="back" label="بازگشت" onPress={() => router.back()} />
      <Text style={{ fontSize: 16, fontWeight: '600' }}>{title}</Text>
      {right ?? <View style={{ width: 40 }} />}
    </View>
  );
}

export function PostCard({ p, onLike, rank }: { p: Post; onLike: () => void; rank?: number }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/post', params: { id: p.id } })}
      style={{ backgroundColor: '#fff', borderRadius: 18, padding: 12, gap: 8 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {rank ? <Text style={{ fontWeight: '800', fontSize: 16, width: 28 }}>{fa(rank)}</Text> : null}
        <Pressable onPress={() => router.push({ pathname: '/u', params: { h: p.by.handle } })} style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', textAlign: 'left' }}>{p.by.name || at(p.by.handle)}</Text>
          <Text style={{ color: C.muted, fontSize: 11.5, textAlign: 'left' }}>
            {at(p.by.handle)} · {ago(p.created)}
            {p.place ? ` · ${p.place}` : ''} · {audienceText(p.audience)}
          </Text>
        </Pressable>
      </View>
      <Text style={{ fontWeight: '600', textAlign: 'left' }}>{p.look.title}</Text>
      {p.restyleOf ? (
        <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
          بازسازی {p.restyleOf.by ? 'لوک ' + at(p.restyleOf.by.handle) : 'یک لوک'} با کمد خودش
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {p.look.pieces.slice(0, 4).map((g, i) => (
          <Pic key={i} g={{ ...g, image: g.image ?? undefined }} w={72} h={86} radius={10} />
        ))}
      </View>
      {p.caption ? <Text style={{ textAlign: 'left' }}>{p.caption}</Text> : null}
      {p.status !== 'ok' ? (
        <Text style={{ color: C.warn, fontSize: 12, textAlign: 'left' }}>{statusText[p.status]}</Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <IconBtn n="heart" label={p.liked ? 'برداشتن پسند' : 'پسندیدن'} on={p.liked} size={34} onPress={onLike} />
        <Text style={{ color: C.muted, fontSize: 12 }}>
          {fa(p.weekLikes ?? p.likes)}
          {p.weekLikes !== undefined ? ' این هفته' : ''}
        </Text>
        <Text style={{ color: C.muted, fontSize: 12, marginStart: 12 }}>{fa(p.comments)} نظر</Text>
      </View>
    </Pressable>
  );
}

/** Optimistic like toggle for a list of posts. */
export const toggleLike = (list: Post[], id: string): Post[] =>
  list.map((x) =>
    x.id === id
      ? {
          ...x,
          liked: !x.liked,
          likes: x.likes + (x.liked ? -1 : 1),
          weekLikes: x.weekLikes === undefined ? undefined : x.weekLikes + (x.liked ? -1 : 1),
        }
      : x,
  );
