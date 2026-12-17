import { useState } from 'react';
import { ScrollView, TextInput, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  CATEGORIES,
  faDate,
  OCCASIONS,
  lookKey,
  planLook,
  styleRules,
  today,
  uid,
  type Look,
  type Occasion,
} from '@poosha/core';
import { useStore } from '../src/store';
import { FlatLay } from '../src/shell';
import { Bar } from '../src/social';
import { pieces, Picker, toggle, shareText } from '../src/studio';
import { Text } from '../src/type';
import { C, Chip, IconBtn, Pic, Pill, st } from '../src/ui';

export default function Studio() {
  const { s, up } = useStore();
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
  const title = name.trim() || OCCASIONS[occ].title;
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
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar
        title={saved ? 'ویرایش استایل' : 'اتاق استایل'}
        right={
          <IconBtn
            n="send"
            label="اشتراک"
            onPress={() => shareText([title, ...visible.map((id) => by(id)!.name)].join('\n'))}
          />
        }
      />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        <View style={[st.card, { marginVertical: 0 }]}>
          <FlatLay ids={visible} byId={by} height={visible.length ? 268 : 85} />
          <View style={[st.row, { justifyContent: 'center' }]}>
            <Pill small kind="outline" icon="swap" title="ترکیب تازه" onPress={regenerate} />
            <Pill
              small
              disabled={!visible.length}
              icon="dress"
              title="پرو روی من"
              onPress={() => router.push({ pathname: '/avatar', params: { ids: visible.join(',') } })}
            />
          </View>
        </View>
        {msg ? <Text style={{ color: C.warn }}>{msg}</Text> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {Object.entries(OCCASIONS).map(([k, o]) => (
            <Chip key={k} on={occ === k} label={o.label} onPress={() => setOcc(k as Occasion)} />
          ))}
        </ScrollView>
        <View style={st.row}>
          <Text style={[st.h3, { flex: 1 }]}>لایه‌ها</Text>
          <Pill small icon="plus" title="افزودن لباس" onPress={() => pick('')} />
        </View>
        {ids.map((id) => {
          const g = by(id);
          return g ? (
            <View key={id} style={[st.row, { padding: 9, backgroundColor: C.card, borderRadius: 16 }]}>
              <Pressable
                onPress={() => pick(g.category)}
                style={[st.row, { flex: 1, opacity: hidden.includes(id) ? 0.5 : 1 }]}
              >
                <Pic g={g} w={46} h={56} radius={8} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1}>{g.name}</Text>
                  <Text style={st.muted}>
                    {CATEGORIES[g.category]}
                    {id.startsWith('wish:') ? ' · آرزو' : ''}
                  </Text>
                </View>
              </Pressable>
              {!id.startsWith('wish:') && (
                <Chip label="ثابت" on={locks.includes(id)} onPress={() => lock(toggle(locks, id))} />
              )}
              <Pressable hitSlop={6} onPress={() => hide(toggle(hidden, id))}>
                <Text style={{ color: C.accent }}>{hidden.includes(id) ? 'نمایش' : 'پنهان'}</Text>
              </Pressable>
              <IconBtn n="close" label="حذف لایه" size={30} onPress={() => change(toggle(ids, id))} />
            </View>
          ) : null;
        })}
        {wish ? (
          <Text style={st.notice}>این پیش‌نمایش شامل آرزوهاست. برای ثبت در کمد، ابتدا خرید را در آرزوها تأیید کن.</Text>
        ) : (
          <>
            <TextInput style={st.input} value={name} onChangeText={setName} placeholder={OCCASIONS[occ].title} />
            <TextInput style={st.input} value={location} onChangeText={setLocation} placeholder="مکان" />
            <TextInput style={st.input} value={notes} onChangeText={setNotes} placeholder="یادداشت" multiline />
            {!planned?.worn && (
              <>
                <Chip label="ثبت در تقویم" on={calendar} onPress={() => setCalendar(!calendar)} />
                {calendar && (
                  <View style={[st.row, { justifyContent: 'space-between' }]}>
                    <Pill kind="outline" small title="روز قبل" onPress={() => shift(-1)} />
                    <Text>{faDate(date)}</Text>
                    <Pill kind="outline" small title="روز بعد" onPress={() => shift(1)} />
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      <View style={{ padding: 12 }}>
        <Pill
          title={wish ? 'رفتن به آرزوها' : p.trip ? 'ثبت در سفر و دفتر من' : 'ذخیره در دفتر من'}
          disabled={!visible.length}
          onPress={() => (wish ? router.push('/wishlist') : save())}
        />
      </View>
      {picker !== null && (
        <Picker selected={ids} onClose={() => pick(null)} onDone={change} category={picker} ownedOnly={!!p.trip} />
      )}
    </SafeAreaView>
  );
}
