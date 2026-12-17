// Today: today's look from the user's own closet as a product flat-lay with quick actions.
import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '../../src/type';
import { router } from 'expo-router';
import {
  OCCASIONS,
  fa,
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
import { FlatLay, Header } from '../../src/shell';
import { useStore } from '../../src/store';
import { C, Icon, Chip, IconBtn, Pill, st } from '../../src/ui';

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
import Svg, { Path, Circle } from 'react-native-svg';

function Welcome() {
  return (
    <View
      style={{
        backgroundColor: '#492637',
        borderRadius: 28,
        padding: 22,
        alignItems: 'center',
        gap: 10,
        overflow: 'hidden',
      }}
    >
      <Svg width="100%" height={143} viewBox="0 0 300 145" fill="none" strokeLinecap="round">
        <Circle cx="150" cy="90" r="85" fill="#613248" />
        <Path d="M75 132V78a75 75 0 0 1 150 0v54M64 132h172" stroke="#af7181" strokeWidth="1.25" />
        <Path d="M139 45a11 11 0 1 1 15 10q-4 2-4 9l62 32q8 6 0 9H88q-8-3 0-9l62-32" stroke="#f8d7b6" strokeWidth="4" />
        <Path d="M111 84q14 2 31 16t29 7q-10 15-24 13t-34-18q-8-8-2-18" fill="#d88486" />
        <Path
          d="M230 26q0 17 17 17-17 0-17 17 0-17-17-17 17 0 17-17M57 71q0 11 11 11-11 0-11 11 0-11-11-11 11 0 11-11"
          fill="#ffdeb4"
        />
      </Svg>
      <Text style={{ color: '#fff', fontSize: 23, fontWeight: '700' }}>از کمد خودت شروع کن</Text>
      <Text style={{ color: '#f4dce4', textAlign: 'center', lineHeight: 24 }}>
        یک بالاتنه، یک شلوار و یک جفت کفش اضافه کن تا اولین استایلت را بچینیم.
      </Text>
      <Pill
        kind="white"
        title="افزودن اولین لباس"
        icon="plus"
        onPress={() => router.push('/add')}
        style={{ marginTop: 8, alignSelf: 'stretch' }}
      />
    </View>
  );
}
export default function Today() {
  const { s, byId, up, user } = useStore(),
    city = s.profile.city,
    wx = !!s.profile.weather;
  const weatherResult = useWeather(city, wx);
  const weather = weatherResult ?? undefined;
  const [occ, setOcc] = useState<Occasion>('daily'),
    [index, setIndex] = useState(0),
    [feed, setFeed] = useState<Post[]>([]);
  useEffect(() => {
    if (user)
      client.social
        .feed()
        .then((r) => setFeed(r.posts.filter((p) => !p.mine).slice(0, 5)))
        .catch(() => {});
    else setFeed([]);
  }, [user]);
  const results = useMemo(
    () =>
      styleRules(s.wardrobe, { occasion: occ, locked: [], excluded: [] }, 6, seasonFor(weather), {
        weather,
        taste: s.profile.taste,
      }),
    [occ, s.wardrobe, s.profile.taste, weather],
  );
  const looks = results.ok ? results.looks : [],
    l = looks[index % looks.length],
    saved = l && s.saved.find((x) => lookKey(x.ids) === lookKey(l.ids));
  const plans = s.plan.filter((p) => p.date === today());
  const suggestions = useMemo(
    () =>
      (['work', 'cafe', 'party', 'gym', 'travel'] as Occasion[])
        .filter((o) => o !== occ)
        .flatMap((o) => {
          const r = styleRules(s.wardrobe, { occasion: o, locked: [], excluded: [] }, 1, seasonFor(weather), {
            weather,
            taste: s.profile.taste,
          });
          return r.ok ? r.looks : [];
        }),
    [s.wardrobe, occ, weather, s.profile.taste],
  );
  return (
    <View style={{ flex: 1 }}>
      <Header />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 120, gap: 16 }}>
        <View style={st.row}>
          <Text style={[st.h1, { flex: 1 }]} numberOfLines={1}>
            {s.profile.name ? 'سلام، ' + s.profile.name : 'امروز چی بپوشم؟'}
          </Text>
          <IconBtn n="help" label="راهنما" onPress={() => router.push('/help')} />
        </View>
        <Pressable
          onPress={() => router.navigate('/stylist')}
          style={[st.row, { backgroundColor: '#f6e5e8', padding: 12, borderRadius: 18 }]}
        >
          <Icon n="stylist" c={C.accent} s={25} />
          <Text style={{ flex: 1, color: C.accent, fontSize: 15 }}>از استایلیست پوشا بپرس…</Text>
          <View style={{ transform: [{ scaleX: -1 }], backgroundColor: C.accent, borderRadius: 17, padding: 6 }}>
            <Icon n="send" c="#fff" s={18} />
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
            body={p.worn ? 'امروز پوشیدی' : 'برای امروز برنامه‌ریزی شده'}
            onPress={() => openStudio(p.ids, { plan: p.id, date: p.date })}
          />
        ))}
        {!s.wardrobe.length ? (
          <Welcome />
        ) : (
          <>
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Text style={st.h3}>پیشنهاد امروز</Text>
              <Pressable onPress={() => router.push('/me')} style={st.row}>
                <Icon n="sun" s={19} />
                <Text style={st.muted}>
                  {weather
                    ? city + ' · ' + fa(weather.tempC) + '° ' + weather.label
                    : wx
                      ? weatherResult === null
                        ? 'هوا در دسترس نیست'
                        : 'بررسی آب‌وهوا'
                      : 'تنظیم آب‌وهوا'}
                </Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {Object.entries(OCCASIONS).map(([k, o]) => (
                <Chip
                  key={k}
                  label={o.label}
                  on={occ === k}
                  onPress={() => {
                    setOcc(k as Occasion);
                    setIndex(0);
                  }}
                />
              ))}
            </ScrollView>
            {l ? (
              <View style={[st.card, { marginVertical: 0, gap: 10 }]}>
                <View style={st.row}>
                  <Text style={[st.h3, { flex: 1 }]}>{l.title}</Text>
                  <Text style={st.src}>قواعد محلی</Text>
                  <IconBtn
                    n="bookmark"
                    label="ذخیره"
                    on={!!saved}
                    c={saved ? C.accent : C.ink}
                    onPress={() => up((x) => (saved ? unsaveLook(x, saved.id) : saveLook(x, l)))}
                  />
                </View>
                <Pressable onPress={() => openStudio(l.ids, { occasion: occ })}>
                  <FlatLay ids={l.ids} byId={byId} height={260} />
                </Pressable>
                <Text style={st.muted}>{l.reason}</Text>
                <View style={st.row}>
                  <IconBtn n="up" label="پسندیدم" onPress={() => up((x) => rateLook(x, l.ids, 1))} />
                  <IconBtn n="down" label="نپسندیدم" onPress={() => up((x) => rateLook(x, l.ids, -1))} />
                  <IconBtn n="cal" label="برای امروز" onPress={() => up((x) => planLook(x, today(), l.ids, l.title))} />
                  <View style={{ flex: 1 }} />
                  {looks.length > 1 && <IconBtn n="swap" label="ترکیب بعدی" onPress={() => setIndex(index + 1)} />}
                  <Pill small title="ویرایش و پرو" onPress={() => openStudio(l.ids, { occasion: occ })} />
                </View>
                <Pill small kind="outline" title="امروز پوشیدم" onPress={() => up((x) => markWorn(x, l.ids))} />
              </View>
            ) : (
              <View style={[st.card, { gap: 12 }]}>
                <Text style={st.h3}>کمدت را کامل کن</Text>
                <Text style={st.muted}>{!results.ok ? results.reason : 'ترکیبی باقی نماند.'}</Text>
                <Pill title="افزودن لباس" onPress={() => router.push('/add')} />
                {!!s.profile.taste?.hidden.length && (
                  <Pill
                    kind="outline"
                    title="نمایش دوباره پیشنهادهای پنهان"
                    onPress={() =>
                      up((x) => ({ ...x, profile: { ...x.profile, taste: { ...x.profile.taste!, hidden: [] } } }))
                    }
                  />
                )}
              </View>
            )}
            {suggestions.length > 0 && (
              <>
                <Text style={st.h3}>برای موقعیت‌های دیگر</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  {suggestions.map((a) => (
                    <Pressable
                      key={a.occasion}
                      style={{ width: 178, padding: 10, backgroundColor: C.card, borderRadius: 18 }}
                      onPress={() => openStudio(a.ids, { occasion: a.occasion })}
                    >
                      <FlatLay ids={a.ids} byId={byId} height={168} />
                      <Text style={st.h3}>{OCCASIONS[a.occasion].label}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}
          </>
        )}
        {!s.profile.onboarded && (
          <Row
            icon="me"
            title="سبک خودت را انتخاب کن"
            body="نام، شهر و سلیقه‌ات را به پوشا بگو"
            onPress={() => router.push('/me')}
          />
        )}
        <Row
          icon="image"
          title="از روی عکس استایل بساز"
          body="لباس‌های مشابه را در کمدت پیدا کن"
          onPress={() => router.navigate('/discover')}
        />
        <Row
          icon="cal"
          title="برنامه‌ریزی سفر"
          body="از برنامه روزانه تا فهرست چمدان"
          onPress={() => router.push('/trip-new')}
        />
      </ScrollView>
    </View>
  );
}
