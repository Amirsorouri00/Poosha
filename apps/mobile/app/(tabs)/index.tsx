// Today: today's look from the user's own closet as a product flat-lay with quick actions.
import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Text } from '../../src/type';
import { router } from 'expo-router';
import {
  CATEGORIES,
  OCCASIONS,
  fa,
  type Category,
  type Garment,
  type Look,
  markWorn,
  planLook,
  rateLook,
  saveLook,
  seasonFor,
  styleRules,
  today,
  unsaveLook,
  type Occasion,
  type WeatherNow,
} from '@poosha/core';
import { fetchWeather } from '@poosha/core/weather';
import { asWish, bookmark, isBookmarked, sampleProducts, type ShopProduct } from '@poosha/core/shop';
import { asGarment } from '@poosha/core/wish';
import { FlatLay, Header } from '../../src/shell';
import { useStore } from '../../src/store';
import { useHarmony } from '../../src/harmony';
import { C, Icon, Chip, IconBtn, Pill, Pic, st } from '../../src/ui';

/** Today's weather for the profile city, cached for an hour; only after the user turned it on. */
function useWeather(city: string, on: boolean): WeatherNow | null | undefined {
  const [w, setW] = useState<WeatherNow | null>();
  useEffect(() => {
    setW(undefined);
    if (!on) return;
    let active = true;
    const k = 'poosha.weather',
      now = Date.now();
    (async () => {
      try {
        const c = JSON.parse((await AsyncStorage.getItem(k)) || 'null');
        if (c && c.city === city && now - c.at < 3_600_000) {
          if (active) setW(c.w);
          return;
        }
      } catch {
        /* refetch */
      }
      const x = await fetchWeather(city);
      if (active) setW(x);
      if (x) AsyncStorage.setItem(k, JSON.stringify({ city, at: now, w: x })).catch(() => {});
    })();
    return () => {
      active = false;
    };
  }, [city, on]);
  return w;
}

import { Row, openStudio } from '../../src/studio';
import { lookKey } from '@poosha/core';
import { client } from '../../src/store';
import type { Post } from '@poosha/core/social';

import { useFrame, center } from '../../src/frame';
import { BlurView } from 'expo-blur';
const occasions = {
  daily: 'Casual',
  gym: 'Athleisure',
  work: 'Work',
  cafe: 'Casual',
  formal: 'Formal',
  party: 'Evening',
  travel: 'Casual',
};
const titles = {
  daily: 'Everyday Essentials',
  gym: 'Evening Workout',
  work: 'A Day at Work',
  cafe: 'Library Visit',
  formal: 'Formal Event',
  party: 'Night Out',
  travel: 'Weekend Getaway',
};
/** Home feed scenarios (like Alta's): each maps to one of the rules' occasions; the feed cycles through them. */
const SCENES: { occasion: Occasion; en: string; fa: string; tagEn: string; tagFa: string }[] = [
  { occasion: 'cafe', en: 'Weekend Brunch', fa: 'برانچ آخر هفته', tagEn: 'Casual', tagFa: 'راحت' },
  { occasion: 'daily', en: 'City Exploration', fa: 'گشت‌وگذار در شهر', tagEn: 'Casual', tagFa: 'روزمره' },
  { occasion: 'gym', en: 'Workout Session', fa: 'تمرین ورزشی', tagEn: 'Athleisure', tagFa: 'ورزشی' },
  { occasion: 'work', en: 'Office Day', fa: 'یک روز کاری', tagEn: 'Work', tagFa: 'کاری' },
  { occasion: 'party', en: 'Date Night', fa: 'قرار شبانه', tagEn: 'Evening', tagFa: 'شب' },
  { occasion: 'travel', en: 'Travel Day', fa: 'روز سفر', tagEn: 'Comfort', tagFa: 'راحت' },
  { occasion: 'formal', en: 'Important Meeting', fa: 'جلسه‌ی مهم', tagEn: 'Formal', tagFa: 'رسمی' },
  { occasion: 'cafe', en: 'Coffee with Friends', fa: 'قهوه با دوستان', tagEn: 'Relaxed', tagFa: 'آرام' },
  { occasion: 'party', en: 'Family Gathering', fa: 'دورهمی خانوادگی', tagEn: 'Smart casual', tagFa: 'شیک و راحت' },
  { occasion: 'daily', en: 'Running Errands', fa: 'کارهای روزمره', tagEn: 'Easy', tagFa: 'ساده' },
];
const TIPS = [
  'پوشا هر استایل را اول از لباس‌های کمد خودت می‌چیند.',
  'هرچه لباس بیشتری اضافه کنی، پیشنهادها شخصی‌تر می‌شوند.',
  'قلب یعنی ذخیره؛ «نپسندیدم» یعنی کمتر شبیهش را می‌بینی.',
];
type Composed = { looks: Look[]; extra?: Garment[]; note?: string; missing?: string };

/** One feed card: its looks are put together after the card is on screen, with a loading state until then. */
function SceneCard({ index, scene, offset, compose, stamp, onShop }: {
  index: number; scene: (typeof SCENES)[number]; offset: number; compose: (o: Occasion, n: number) => Composed; stamp: string; onShop: (l: Look) => void;
}) {
  const { t } = useFrame(), { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const h = setTimeout(() => setReady(true), 30);
    return () => clearTimeout(h);
  }, []);
  const res = useMemo(() => {
    if (!ready) return null;
    const r = compose(scene.occasion, (offset + 1) * 2);
    return { ...r, looks: r.looks.slice(offset * 2, offset * 2 + 2) };
  }, [ready, stamp, offset]);
  if (res && !res.looks.length) return null; // nothing new for this occasion
  const heading = { title: t(scene.en, scene.fa), label: t(scene.tagEn, scene.tagFa) };
  if (!res) {
    const w = Math.min(width, 640);
    return (
      <View>
        <View style={[st.row, { height: 56, paddingHorizontal: 16 }]}>
          <Text style={{ flex: 1, fontSize: 16 }}>{heading.title}</Text>
          <Text style={{ fontSize: 13, color: '#919191' }}>{heading.label}</Text>
        </View>
        <View style={[center, { backgroundColor: C.panel, height: w * 0.675 + 102, gap: 14, paddingHorizontal: 40 }]}>
          <ActivityIndicator color="#999" />
          <Text style={{ color: '#8a8a8a', textAlign: 'center', fontSize: 13 }}>{TIPS[index % TIPS.length]}</Text>
        </View>
      </View>
    );
  }
  return <Outfit occasion={scene.occasion} heading={heading} looks={res.looks} extra={res.extra} shopNote={res.note} onShop={onShop} />;
}

function Outfit({
  looks: raw,
  occasion,
  onChoose,
  missing,
  onMore,
  extra,
  shopNote,
  onShop,
  heading,
}: {
  heading?: { title: string; label: string };
  looks: Look[];
  occasion: Occasion;
  onChoose?: () => void;
  missing?: string;
  onMore?: () => void;
  /** Shop pieces that complete looks the closet cannot (ids start with "wish:"). */
  extra?: Garment[];
  shopNote?: string;
  /** Bookmark a look's shop pieces, so the look resolves from the wishlist once saved or edited. */
  onShop?: (l: Look) => void;
}) {
  const { s, byId: own, up } = useStore(),
    byId = (id: string) => own(id) ?? extra?.find((g) => g.id === id),
    h = useHarmony(raw, byId),
    looks = h.looks,
    { t } = useFrame(),
    { width } = useWindowDimensions(),
    [n, set] = useState(0),
    [details, show] = useState(false);
  const w = Math.min(width, 640),
    l = looks[n % looks.length],
    saved = l && s.saved.find((x) => lookKey(x.ids) === lookKey(l.ids));
  const title = heading?.title ?? t(titles[occasion], OCCASIONS[occasion].title);
  const isShop = (a: Look) => a.ids.some((id) => id.startsWith('wish:') && !own(id));
  const studio = (a: Look) => {
    if (isShop(a)) onShop?.(a);
    openStudio(a.ids, { occasion, title });
  };
  const open = () => (l ? studio(l) : router.push('/add'));
  return (
    <View>
      <Pressable onPress={onChoose ?? open} style={[st.row, { height: 56, paddingHorizontal: 16 }]}>
        <Text style={{ flex: 1, fontSize: 16, fontWeight: '400' }}>{title}</Text>
        <Text style={{ fontSize: 13, color: '#919191' }}>{heading?.label ?? t(occasions[occasion], OCCASIONS[occasion].label)}</Text>
      </Pressable>
      <View style={{ backgroundColor: C.panel }}>
        {l ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={(e) =>
              set(Math.max(0, Math.min(looks.length - 1, Math.round(e.nativeEvent.contentOffset.x / w))))
            }
            style={{ direction: 'ltr' }}
          >
            {looks.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => studio(a)}
                style={{ width: w, alignItems: 'center', paddingTop: 12 }}
              >
                <View style={{ width: '55%' }}>
                  <FlatLay ids={a.ids} byId={byId} height={w * 0.675} />
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <Pressable onPress={open} style={[center, { height: w * 0.675 + 12, gap: 12 }]}>
            {s.wardrobe.length ? (
              <View style={{ width: '55%' }}>
                <FlatLay ids={s.wardrobe.slice(0, 4).map((g) => g.id)} byId={byId} height={w * 0.62} />
              </View>
            ) : (
              <>
                <View style={[center, { width: 52, height: 52, backgroundColor: '#fff', borderRadius: 28 }]}>
                  <Icon n="plus" s={24} />
                </View>
                <Text style={{ fontSize: 15, fontWeight: '500' }}>{t('Add your first item', 'افزودن اولین لباس')}</Text>
              </>
            )}
          </Pressable>
        )}
        {looks.length > 1 && (
          <Pressable
            pointerEvents="none"
            disabled
            style={{
              position: 'absolute',
              top: 14,
              end: 16,
              backgroundColor: '#0004',
              borderRadius: 15,
              paddingHorizontal: 7,
              paddingVertical: 4,
            }}
          >
            <Text style={{ fontSize: 12, color: 'white' }}>
              {(n % looks.length) + 1}/{looks.length}
            </Text>
          </Pressable>
        )}
        <Pressable style={[st.row, center, { height: 34, gap: 4 }]} onPress={() => show(!details)}>
          <Text style={{ fontSize: 12, color: '#828282' }}>
            {l && isShop(l)
              ? t(
                  `${l.ids.length} items suggested · ${l.ids.filter((id) => !own(id)).length} to buy`,
                  `${fa(l.ids.length)} تکه پیشنهادی · ${fa(l.ids.filter((id) => !own(id)).length)} برای خرید`,
                )
              : l
              ? t(l.ids.length + ' items suggested', l.ids.length + ' تکه پیشنهادی')
              : missing ?? t('Add a top, bottoms and shoes', 'یک بالاتنه، شلوار و کفش اضافه کن')}
          </Text>
          <Icon n="help" s={13} c="#999" />
        </Pressable>
        {details && (
          <Text style={{ paddingHorizontal: 18, textAlign: 'center', fontSize: 12 }}>
            {l && isShop(l) && shopNote ? shopNote + ' ' : ''}
            {l?.reason || t('Suggestions use your own closet.', 'از لباس‌های خودت پیشنهاد می‌دهیم.')}
            {l && h.score(l)
              ? t(' · Harmony ', ' · هماهنگی ') + fa(Math.round(h.score(l)!.score * 100)) + '٪ (B3, ' + (h.score(l)!.ranOn === 'phone' ? t('on phone', 'روی گوشی') : t('on laptop', 'روی لپ‌تاپ')) + ')'
              : ''}
          </Text>
        )}
        <View style={[st.row, center, { height: 56, gap: 4 }]}>
          {(looks.length ? looks : [null]).map((_, i) => (
            <View
              key={i}
              style={{
                width: 3,
                height: 11,
                borderRadius: 3,
                backgroundColor: i === n % Math.max(looks.length, 1) ? '#101010' : '#cecece',
              }}
            />
          ))}
        </View>
        {!!onMore && (
          <Pressable onPress={onMore} style={[st.row, center, { height: 40, marginTop: -16, gap: 6 }]}>
            <Icon n="plus" s={14} c="#555" />
            <Text style={{ fontSize: 13, color: '#555' }}>{t('More looks', 'پیشنهادهای بیشتر')}</Text>
          </Pressable>
        )}
      </View>
      <View style={[st.row, { height: 68, paddingHorizontal: 8, gap: 0 }]}>
        <IconBtn
          n="heart"
          size={38}
          label={t('Save look', 'ذخیره')}
          on={!!saved}
          onPress={() => {
            if (!l) return open();
            if (!saved) h.judged(l, 'kept');
            if (!saved && isShop(l)) onShop?.(l);
            up((x) => (saved ? unsaveLook(x, saved.id) : saveLook(x, { ...l, title })));
          }}
        />
        <IconBtn n="pencil" size={38} label={t('Customize', 'ویرایش')} onPress={open} />
        <IconBtn
          n="down"
          size={38}
          label={t('Dislike', 'نپسندیدم')}
          onPress={() => {
            if (!l) return onChoose?.();
            h.judged(l, 'deleted');
            up((x) => rateLook(x, l.ids, -1));
          }}
        />
        <View style={{ flex: 1 }} />
        <Pill
          small
          style={{ minHeight: 44, paddingHorizontal: 18, marginEnd: 8 }}
          title={t('Create Avatar', 'ساخت آواتار')}
          onPress={() => router.push({ pathname: '/avatar', params: { ids: l?.ids.join(',') ?? '' } })}
        />
      </View>
      {l && details && (
        <View style={[st.wrap, { paddingHorizontal: 16 }]}>
          <Chip label={t('Like', 'پسندیدم')} onPress={() => up((x) => rateLook(x, l.ids, 1))} />
          <Chip label={t('Plan today', 'برای امروز')} onPress={() => up((x) => planLook(x, today(), l.ids, title))} />
          <Chip label={t('Wore today', 'امروز پوشیدم')} onPress={() => up((x) => markWorn(x, l.ids))} />
        </View>
      )}
    </View>
  );
}
export default function Today() {
  const { s, up, user } = useStore(),
    city = s.profile.city,
    wx = !!s.profile.weather;
  const weatherResult = useWeather(city, wx);
  const weather = weatherResult ?? undefined;
  const [occ, setOcc] = useState<Occasion>(() =>
      new Date().getHours() >= 18 && s.wardrobe.some((g) => g.occasions.includes('gym')) ? 'gym' : 'daily',
    ),
    [choose, show] = useState(false),
    [limit, setLimit] = useState(6),
    [feed, setFeed] = useState<Post[]>([]);
  useEffect(() => {
    if (user)
      client.social
        .feed()
        .then((r) => setFeed(r.posts.filter((p) => !p.mine).slice(0, 5)))
        .catch(() => {});
    else setFeed([]);
  }, [user]);
  // Ask for 6 looks beyond what is shown, so «more looks» appears only when there really are more.
  const ahead = useMemo(
    () =>
      styleRules(s.wardrobe, { occasion: occ, locked: [], excluded: [] }, limit + 6, seasonFor(weather), {
        weather,
        taste: s.profile.taste,
      }),
    [occ, s.wardrobe, s.profile.taste, weather, limit],
  );
  const results = useMemo(() => (ahead.ok ? { ...ahead, looks: ahead.looks.slice(0, limit) } : ahead), [ahead, limit]);
  const moreOwn = ahead.ok && ahead.looks.length > limit;
  useEffect(() => setLimit(6), [occ]);
  const [shop, setShop] = useState<ShopProduct[]>([]);
  useEffect(() => {
    client.shops.products({ limit: 500 }).then((r) => setShop(r.products)).catch(() => {});
  }, []);
  // Shop pieces that can complete a look the closet cannot: per category, one per colour (real listings first, else the
  // labelled sample catalogue). Saving or editing such a look bookmarks the piece to the wishlist.
  const shopPool = useMemo(() => {
    const product = new Map<string, ShopProduct>(), byCat: Partial<Record<Category, Garment[]>> = {};
    for (const c of ['top', 'bottom', 'dress', 'layer', 'shoes', 'bag'] as Category[]) {
      let pool = shop.filter((p) => p.category === c);
      if (!pool.length) pool = sampleProducts().filter((p) => p.category === c);
      const seen = new Set<string>();
      byCat[c] = pool
        .filter((p) => !seen.has(p.color) && !!seen.add(p.color))
        .slice(0, 12)
        .map((p) => {
          const g = asGarment({ ...asWish(p), addedAt: today() });
          product.set(g.id, p);
          return g;
        });
    }
    return { byCat, product };
  }, [shop]);
  const compose = (occasion: Occasion, n: number): Composed => {
    const season = seasonFor(weather), ctx = { weather, taste: s.profile.taste };
    const own = styleRules(s.wardrobe, { occasion, locked: [], excluded: [] }, n, season, ctx);
    if (own.ok) return { looks: own.looks };
    const need = own.missing ?? [];
    if (!need.length) return { looks: [], missing: own.reason };
    const extra = need.flatMap((c) => shopPool.byCat[c] ?? []);
    const r = styleRules([...s.wardrobe, ...extra], { occasion, locked: [], excluded: [] }, n, season, ctx);
    if (!r.ok || !r.looks.length) return { looks: [], missing: own.reason };
    const used = [...new Set(r.looks.flatMap((l) => l.ids))].map((id) => shopPool.product.get(id)).filter((p): p is ShopProduct => !!p);
    const label = used.some((p) => p.sample) ? 'فروشگاه نمونه؛ محصول واقعی نیست' : [...new Set(used.map((p) => p.shopLabel))].join('، ');
    const names = need.map((c) => CATEGORIES[c]).join(' و ');
    const note = s.wardrobe.length
      ? `در کمدت ${names} نیست؛ برای خرید اضافه شد (${label}).` +
        (need.includes('bottom') && s.wardrobe.filter((g) => g.category === 'top').length >= 2
          ? ' اگر یکی از بالاتنه‌ها پیراهن یکسره یا ست است، دسته‌اش را در کمد درست کن.'
          : '')
      : `پیشنهاد از فروشگاه (${label})؛ لباس‌هایت را اضافه کن تا از کمد خودت بچینیم.`;
    return { looks: r.looks, extra, note };
  };
  const stamp = [s.wardrobe.map((g) => g.id + g.category + g.color).join(','), shop.length, weather?.feelsC ?? '', s.profile.taste?.hidden.length ?? 0].join('|');
  const fill = useMemo(() => {
    if (results.ok) return null;
    const r = compose(occ, limit + 6);
    return r.looks.length ? { looks: r.looks.slice(0, limit), extra: r.extra, note: r.note, more: r.looks.length > limit } : null;
  }, [results, stamp, occ, limit]);
  const bookmarkShop = (l: Look) =>
    up((x) => l.ids.reduce((acc, id) => { const p = shopPool.product.get(id); return p && !isBookmarked(acc, p) ? bookmark(acc, p) : acc; }, x));
  // Why no look: name the missing piece; two or more tops and no bottom often means a dress or set was saved as a top.
  const missing = useMemo(() => {
    if (results.ok || !s.wardrobe.length) return undefined;
    const tops = s.wardrobe.filter((g) => g.category === 'top').length;
    const need = (results.missing ?? []).map((c) => CATEGORIES[c]).join(' و ');
    const base = need ? `برای یک استایل کامل ${need} لازم است.` : results.reason;
    return results.missing?.includes('bottom') && tops >= 2
      ? base + ' اگر یکی از بالاتنه‌ها پیراهن یکسره یا ست است، دسته‌اش را در کمد درست کن.'
      : base;
  }, [results, s.wardrobe]);
  const looks = useMemo(() => {
    if (!results.ok) return [];
    const season = seasonFor(weather);
    const layer = s.wardrobe.find(
      (g) => g.category === 'layer' && g.occasions.includes(occ) && (g.season === 'all' || g.season === season),
    );
    if (!layer || (weather ? weather.feelsC >= 14 : !['winter', 'autumn'].includes(season))) return results.looks;
    const cold = styleRules(s.wardrobe, { occasion: occ, locked: [layer.id], excluded: [] }, 1, season, {
      weather,
      taste: s.profile.taste,
    });
    if (!cold.ok || !cold.looks.length) return results.looks;
    return [...cold.looks, ...results.looks.filter((l) => !cold.looks.some((a) => lookKey(a.ids) === lookKey(l.ids)))];
  }, [results, occ, s.wardrobe, weather, s.profile.taste]);
  const plans = s.plan.filter((p) => p.date === today());
  // Endless feed: cycle the scenarios; a scenario whose occasion appeared before shows the next looks, not the same ones.
  const [shown, setShown] = useState(3);
  const feedCards = useMemo(() => {
    const seen: Partial<Record<Occasion, number>> = { [occ]: Math.ceil(limit / 2) }; // the top card already shows these
    return Array.from({ length: shown }, (_, k) => {
      const scene = SCENES[k % SCENES.length];
      const offset = seen[scene.occasion] ?? 0;
      seen[scene.occasion] = offset + 1;
      return { k, scene, offset };
    });
  }, [shown, occ, limit]);

  const { dir, t, bottom } = useFrame(),
    count = s.wardrobe.length,
    h = new Date().getHours();
  return (
    <View style={{ flex: 1, direction: dir, backgroundColor: 'white' }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 210 }}
        scrollEventThrottle={250}
        onScroll={(e) => {
          const { layoutMeasurement: l, contentOffset: o, contentSize: c } = e.nativeEvent;
          if (l.height + o.y > c.height - 900) setShown((n) => (n < 30 ? n + 3 : n));
        }}
      >
        <Header />
        <View style={[st.row, { height: 96, paddingHorizontal: 16 }]}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontSize: 19, fontWeight: '500' }}>
            {t(h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening', 'سلام')}
            {s.profile.name ? t(', ', '، ') + s.profile.name.split(' ')[0] : ''}
          </Text>
          <Pressable onPress={() => router.push('/me')} style={[st.row, { gap: 5 }]}>
            <Icon n={h >= 18 ? 'moon' : 'sun'} c="#41546a" fill={h >= 18 ? '#41546a' : 'none'} s={19} />
            <View>
              <Text style={{ fontSize: 12, fontWeight: '500' }}>
                {weather ? weather.tempC + '°' : t('Weather', 'هوا')}
              </Text>
              <Text style={{ fontSize: 10, color: '#999' }}>
                {weather
                  ? 'H:' + weather.hiC + '° L:' + weather.loC + '°'
                  : wx
                    ? weatherResult === null
                      ? '—'
                      : '…'
                    : t('Set up', 'تنظیم')}
              </Text>
            </View>
          </Pressable>
        </View>
        <Pressable
          accessibilityLabel={t('Ask Poosha', 'استایلیست')}
          onPress={() => router.navigate('/stylist')}
          style={[
            st.row,
            {
              height: 44,
              backgroundColor: C.panel,
              marginHorizontal: 16,
              paddingStart: 12,
              paddingEnd: 5,
              borderRadius: 27,
            },
          ]}
        >
          <Icon n="spark" s={19} c="#777" />
          <Text style={{ flex: 1, color: '#757575', fontSize: 14 }}>
            {t('Ask Poosha what to wear to work', 'از استایلیست پوشا بپرس…')}
          </Text>
          <View style={[center, { backgroundColor: '#000', width: 32, height: 32, borderRadius: 16 }]}>
            <Icon n="send" c="white" s={17} />
          </View>
        </Pressable>
        {feed.length > 0 && (
          <ScrollView horizontal>
            {feed.map((p) => (
              <Chip
                key={p.id}
                label={p.by.name + ' · ' + p.look.title}
                onPress={() => router.push({ pathname: '/post', params: { id: p.id } })}
              />
            ))}
          </ScrollView>
        )}
        {plans.map((p) => (
          <Row
            key={p.id}
            icon="cal"
            title={p.title}
            body={p.worn ? t('Worn today', 'امروز پوشیدی') : t('Scheduled today', 'برای امروز')}
            onPress={() => openStudio(p.ids, { plan: p.id, date: p.date })}
          />
        ))}
        {choose && (
          <ScrollView horizontal contentContainerStyle={{ padding: 14 }}>
            {(Object.keys(OCCASIONS) as Occasion[]).map((k) => (
              <Chip
                key={k}
                label={t(titles[k], OCCASIONS[k].label)}
                on={occ === k}
                onPress={() => {
                  setOcc(k);
                  show(false);
                }}
              />
            ))}
          </ScrollView>
        )}
        <Outfit
          key={occ}
          occasion={occ}
          looks={fill ? fill.looks : looks}
          missing={missing}
          extra={fill?.extra}
          shopNote={fill?.note}
          onShop={bookmarkShop}
          onChoose={() => show(!choose)}
          onMore={(fill ? fill.more : moreOwn) ? () => setLimit((n) => n + 6) : undefined}
        />
        {!!s.profile.taste?.hidden.length && (
          <Pill
            kind="outline"
            title={t('Restore hidden suggestions', 'نمایش دوباره پیشنهادهای پنهان')}
            onPress={() => up((x) => ({ ...x, profile: { ...x.profile, taste: { ...x.profile.taste!, hidden: [] } } }))}
          />
        )}
        {feedCards.map((c) => (
          <SceneCard key={c.k} index={c.k} scene={c.scene} offset={c.offset} compose={compose} stamp={stamp} onShop={bookmarkShop} />
        ))}
        {shown < 30 && <ActivityIndicator style={{ marginVertical: 24 }} color="#999" />}
        <View style={{ marginTop: count < 10 ? 180 : 0 }} />
        <Row
          title={t('Calendar', 'تقویم')}
          body={t('Plan an outfit', 'برنامه‌ریزی استایل')}
          icon="cal"
          onPress={() => router.push('/plan')}
        />
        <Row
          title={t('Recreate a look', 'از روی عکس استایل بساز')}
          icon="image"
          onPress={() => router.push('/inspiration')}
        />
        <Row title={t('Plan a trip', 'برنامه‌ریزی سفر')} icon="bag" onPress={() => router.push('/trip-new')} />
      </ScrollView>
      {count < 10 && (
        <Pressable
          onPress={() => router.push('/add')}
          style={{
            position: 'absolute',
            bottom: bottom + 72,
            left: 16,
            right: 16,
            borderRadius: 28,
            overflow: 'hidden',
          }}
        >
          <BlurView intensity={40} tint="dark">
            <View style={[st.row, { backgroundColor: '#10101088', height: 96, paddingHorizontal: 18, gap: 16 }]}>
              {s.wardrobe[0]?.image ? (
                <Pic g={s.wardrobe[0]} w={56} h={66} bg="transparent" />
              ) : (
                <View style={[center, { width: 56 }]}>
                  <Icon n="closet" s={35} c="#ddd" w={1.1} />
                </View>
              )}
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={{ color: '#fff', fontWeight: '500', fontSize: 15 }}>
                  {t('Continue personalizing looks', 'پیشنهادها را شخصی‌تر کن')}
                </Text>
                <Text style={{ color: '#eee', fontSize: 13 }}>
                  {t('Add ' + (10 - count) + ' more items for better results', 10 - count + ' لباس دیگر اضافه کن')}
                </Text>
                <View style={st.row}>
                  <View style={{ flex: 1, borderRadius: 4, backgroundColor: '#fff4', height: 5 }}>
                    <View
                      style={{
                        width: (count * 10 + '%') as `${number}%`,
                        height: 5,
                        borderRadius: 4,
                        backgroundColor: 'white',
                      }}
                    />
                  </View>
                  <Text style={{ color: '#eee', fontSize: 11 }}>{count}/10</Text>
                </View>
              </View>
            </View>
          </BlurView>
        </Pressable>
      )}
    </View>
  );
}
