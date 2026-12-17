import { Image } from 'react-native';
import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Render } from '@poosha/core/avatar';
import { useFrame, center, Circle } from '../src/frame';
import { StatusBar } from 'expo-status-bar';
import { useWindowDimensions } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { ScrollView, TextInput, View, Pressable } from 'react-native';

import { router, useLocalSearchParams } from 'expo-router';
import { faDate, OCCASIONS, lookKey, planLook, styleRules, today, uid, type Look, type Occasion } from '@poosha/core';
import { useStore } from '../src/store';
import { FlatLay } from '../src/shell';

import { pieces, Picker, toggle, shareText } from '../src/studio';
import { Text } from '../src/type';
import { C, Chip, Icon, Pic, Pill, st } from '../src/ui';

export default function Studio() {
  const { s, up, user } = useStore();
  const p = useLocalSearchParams<{
    ids?: string;
    look?: string;
    date?: string;
    occasion?: Occasion;
    title?: string;
    trip?: string;
    event?: string;
    plan?: string;
  }>();
  const saved = s.saved.find((l) => l.id === p.look),
    planned = s.plan.find((l) => l.id === p.plan);
  const pool = pieces(s),
    by = (id: string) => pool.find((g) => g.id === id);
  const [ids, set] = useState((saved?.ids ?? planned?.ids ?? p.ids?.split(',') ?? []).filter((id) => by(id)));
  const [locks, lock] = useState<string[]>(ids.filter((id) => id.startsWith('wish:'))),
    [hidden, hide] = useState<string[]>([]),
    [picker, pick] = useState<string | null>(null);
  const [occ, setOcc] = useState<Occasion>(
    saved?.occasion ?? (p.occasion && OCCASIONS[p.occasion] ? p.occasion : 'daily'),
  );
  const [name, setName] = useState(saved?.title ?? planned?.title ?? p.title ?? ''),
    [notes, setNotes] = useState(saved?.notes ?? planned?.notes ?? ''),
    [location, setLocation] = useState(saved?.location ?? planned?.location ?? s.profile.city);
  const [date, setDate] = useState(
      p.date ??
        planned?.date ??
        s.trips?.find((t) => t.id === p.trip)?.events.find((e) => e.id === p.event)?.date ??
        today(),
    ),
    [calendar, setCalendar] = useState(!!p.date || !!planned),
    [msg, setMsg] = useState('');
  const visible = ids.filter((id) => by(id) && !hidden.includes(id)),
    wish = visible.some((id) => id.startsWith('wish:'));
  const { dir, t, top, kind } = useFrame(),
    { height, width } = useWindowDimensions(),
    focused = useIsFocused(),
    [dates, showDates] = useState(false);
  const title = name.trim() || t('My look', OCCASIONS[occ].title);
  const change = (next: string[]) => {
    set(next);
    lock(locks.filter((id) => next.includes(id)));
    hide(hidden.filter((id) => next.includes(id)));
    setMsg('');
    pick(null);
  };
  const regenerate = () => {
    const fixed = visible.filter((id) => locks.includes(id) || id.startsWith('wish:'));
    const r = styleRules(
      pool.filter((g) => !g.id.startsWith('wish:') || fixed.includes(g.id)),
      { occasion: occ, locked: fixed, excluded: hidden },
      8,
    );
    if (!r.ok) return setMsg(r.reason);
    const current = r.looks.findIndex((l) => lookKey(l.ids) === lookKey(visible));
    const next = r.looks.length === 1 && current === 0 ? undefined : r.looks[(current + 1) % r.looks.length];
    if (!next) return setMsg('ترکیب دیگری پیدا نشد. یک لباس را از حالت ثابت خارج کن.');
    change([...next.ids, ...hidden]);
  };
  const shift = (n: number) => {
    const d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + n);
    setDate(today(d));
    setCalendar(true);
  };
  const save = () => {
    const l: Look = {
      id: saved?.id ?? uid(),
      title,
      ids: visible,
      occasion: occ,
      source: 'manual',
      createdAt: saved?.createdAt ?? today(),
      notes,
      location,
    };
    up((x) => {
      const same = x.saved.find(
        (a) =>
          !saved &&
          lookKey(a.ids) === lookKey(visible) &&
          a.title === l.title &&
          a.notes === l.notes &&
          a.location === l.location,
      );
      const y = { ...x, saved: same ? x.saved : [l, ...x.saved.filter((a) => a.id !== l.id)] };
      if (p.trip && p.event)
        y.trips = x.trips?.map((t) => (t.id === p.trip ? { ...t, looks: { ...t.looks, [p.event!]: visible } } : t));
      if (planned && !planned.worn) y.plan = y.plan.filter((a) => a.id !== planned.id);
      if (!calendar || planned?.worn) return y;
      const z = planLook(y, date, visible, title);
      return {
        ...z,
        plan: z.plan.map((a) =>
          a.date === date && !a.worn && lookKey(a.ids) === lookKey(visible) ? { ...a, title, location, notes } : a,
        ),
      };
    });
    if (router.canGoBack()) router.back();
    else router.replace('/lookbook');
  };

  const fit = () => router.push({ pathname: '/avatar', params: { ids: visible.join(',') } });
  const [render, setRender] = useState<string>(),
    [flat, showFlat] = useState(false);
  const key = lookKey(visible);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      AsyncStorage.getItem('poosha.renders:' + (user?.id ?? 'guest'))
        .then((data) => {
          const match = (JSON.parse(data || '[]') as Render[]).find((x) => lookKey(x.lookIds) === key);
          if (active) setRender(match?.image);
        })
        .catch(() => {
          if (active) setRender(undefined);
        });
      return () => {
        active = false;
      };
    }, [key, user?.id]),
  );
  const showRender = !!render && !flat;
  const [scrolled, setScrolled] = useState(false);
  const h = Math.min(height * 0.575, width * 1.25);
  const white = { color: 'white' },
    chip = { backgroundColor: '#222', borderRadius: 24, paddingHorizontal: 13, height: 36 };
  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: 'black', direction: dir }}>
      {focused && <StatusBar style="light" />}
      <View style={[st.row, { height: 56, paddingHorizontal: 16, justifyContent: 'space-between' }]}>
        <Circle
          dark
          icon="left"
          label="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        {scrolled && (
          <View style={{ width: 110, backgroundColor: '#303030' }}>
            <FlatLay ids={visible} byId={by} height={48} />
          </View>
        )}
        <Pill
          kind="white"
          disabled={!visible.length}
          icon={wish ? 'heart' : 'check'}
          title={wish ? t('Wishlist', 'آرزوها') : t('Save', 'ذخیره در دفتر من')}
          onPress={() => (wish ? router.push('/wishlist') : save())}
        />
      </View>
      <ScrollView
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > h * 0.87)}
        scrollEventThrottle={100}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: 62 }}
      >
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={title}
          placeholderTextColor="white"
          style={{
            ...white,
            fontSize: 16,
            height: 52,
            paddingHorizontal: 16,
            textAlign: dir === 'rtl' ? 'right' : 'left',
          }}
        />
        <Pressable
          onPress={visible.length ? fit : () => pick('')}
          style={[center, { backgroundColor: C.panel, height: h }]}
        >
          {showRender ? (
            <Image source={{ uri: render }} resizeMode="contain" style={{ width: '100%', height: h }} />
          ) : visible.length ? (
            <View style={{ width: '95%' }}>
              <FlatLay ids={visible} byId={by} height={h - 18} />
            </View>
          ) : (
            <Pill icon="plus" title={t('Add item', 'افزودن لباس')} onPress={() => pick('')} />
          )}
        </Pressable>
        <View
          style={[
            st.row,
            { height: 68, paddingHorizontal: 12, backgroundColor: 'white', justifyContent: 'space-between' },
          ]}
        >
          <View style={{ flexDirection: 'row', borderRadius: 25, backgroundColor: 'black', padding: 2 }}>
            <Circle
              size={40}
              icon="me"
              label={t('Try on me', 'پرو روی من')}
              raised={false}
              black={!showRender}
              onPress={() => {
                if (!render || showRender) fit();
                showFlat(false);
              }}
            />
            <Circle
              size={40}
              icon="closet"
              label="Flat lay"
              raised={false}
              black={showRender}
              onPress={() => showFlat(true)}
            />
          </View>
          <Pill icon="refresh" title={t('Regenerate', 'ترکیب تازه')} onPress={regenerate} />
        </View>
        {msg && <Text style={{ padding: 14, color: '#ffca92' }}>{msg}</Text>}
        <View style={{ paddingHorizontal: 16, gap: 10, paddingTop: 14 }}>
          {!planned?.worn && (
            <View style={st.row}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: calendar }}
                onPress={() => setCalendar(!calendar)}
                style={[st.row, { flex: 1 }]}
              >
                <View
                  style={[
                    center,
                    {
                      height: 16,
                      width: 16,
                      borderWidth: 1,
                      borderColor: '#aaa',
                      backgroundColor: calendar ? 'white' : '#222',
                    },
                  ]}
                >
                  {calendar && <Icon n="check" s={13} />}
                </View>
                <Text style={white}>{t('Show on calendar', 'ثبت در تقویم')}</Text>
              </Pressable>
              <Pressable style={[chip, st.row]} onPress={() => showDates(!dates)}>
                <Text style={white}>
                  {t(
                    new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                    faDate(date),
                  )}
                </Text>
                <Icon n="chev" c="white" s={14} />
              </Pressable>
            </View>
          )}
          {dates && (
            <View style={[st.row, center]}>
              <Pill small kind="ghostdark" title={t('Previous day', 'روز قبل')} onPress={() => shift(-1)} />
              <Pill small kind="ghostdark" title={t('Next day', 'روز بعد')} onPress={() => shift(1)} />
            </View>
          )}
          <View style={[st.row, { justifyContent: 'space-between' }]}>
            <Text style={white}>{t('Location', 'مکان')}</Text>
            <View style={[chip, st.row]}>
              <Icon n="pin" s={16} c="white" />
              <TextInput
                style={{ color: 'white', minWidth: 58, maxWidth: 172 }}
                value={location}
                onChangeText={setLocation}
                placeholder={t('City', 'شهر')}
                placeholderTextColor="#aaa"
              />
            </View>
          </View>
          {wish && (
            <Text style={{ color: '#bbb' }}>
              {t('Preview only until you own every item.', 'این پیش‌نمایش شامل آرزوهاست.')}
            </Text>
          )}
          {ids
            .slice()
            .sort(
              (a, b) =>
                ['layer', 'top', 'dress', 'bottom', 'shoes', 'bag', 'accessory'].indexOf(by(a)!.category) -
                ['layer', 'top', 'dress', 'bottom', 'shoes', 'bag', 'accessory'].indexOf(by(b)!.category),
            )
            .map((id) => {
              const g = by(id)!;
              return (
                <View key={id} style={{ paddingTop: 30, gap: 16 }}>
                  <View style={center}>
                    <Text style={white}>{kind(g.category)}</Text>
                    <Text
                      style={{ position: 'absolute', end: 4, color: '#aaa', fontSize: 13 }}
                      onPress={() => hide(toggle(hidden, id))}
                    >
                      {hidden.includes(id) ? t('Show', 'نمایش') : t('Hide', 'پنهان')}
                    </Text>
                  </View>
                  <View style={[center, { position: 'relative' }]}>
                    <Pressable
                      accessibilityLabel={g.name}
                      onPress={() => !id.startsWith('wish:') && lock(toggle(locks, id))}
                      style={{
                        width: 112,
                        height: 112,
                        borderWidth: 1,
                        borderColor: locks.includes(id) ? C.sel : 'white',
                        opacity: hidden.includes(id) ? 0.4 : 1,
                        backgroundColor: '#343434',
                      }}
                    >
                      <Pic g={g} w={110} h={110} bg="transparent" />
                      {locks.includes(id) && (
                        <View
                          style={{ position: 'absolute', top: 5, start: 5, backgroundColor: C.sel, borderRadius: 12 }}
                        >
                          <Icon n="check" s={19} c="white" />
                        </View>
                      )}
                      <View style={{ position: 'absolute', top: 4, end: 4 }}>
                        <Circle
                          size={24}
                          icon="close"
                          dark
                          label="Remove layer"
                          raised={false}
                          onPress={() => change(toggle(ids, id))}
                        />
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => pick(g.category)}
                      style={[st.row, { position: 'absolute', start: '68%' }]}
                    >
                      <Icon n="plus" s={16} c="white" />
                      <Text style={white}>{t('Add', 'افزودن')}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          <Pill
            style={{ marginTop: 30, alignSelf: 'center' }}
            kind="white"
            title={t('Add layer', 'افزودن لباس')}
            onPress={() => pick('')}
          />
          <Text style={{ textAlign: 'center', color: '#aaa', fontSize: 12, marginVertical: 12 }}>
            {t('Tap an item to keep it when regenerating.', 'برای ثابت کردن روی لباس بزن.')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {Object.entries(OCCASIONS).map(([k, o]) => (
              <Chip key={k} label={t(k, o.label)} on={occ === k} onPress={() => setOcc(k as Occasion)} />
            ))}
          </ScrollView>
          <TextInput
            style={[chip, white]}
            value={notes}
            onChangeText={setNotes}
            placeholderTextColor="#bbb"
            placeholder={t('Notes', 'یادداشت')}
            multiline
          />
          <Pill
            kind="ghostdark"
            title={t('Share', 'اشتراک')}
            icon="share"
            onPress={() => shareText([title, ...visible.map((id) => by(id)!.name)].join('\n'))}
          />
        </View>
      </ScrollView>
      {picker !== null && (
        <Picker selected={ids} onClose={() => pick(null)} onDone={change} category={picker} ownedOnly={!!p.trip} />
      )}
    </View>
  );
}
