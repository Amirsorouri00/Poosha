// Calendar (from the header date): Jalali month grid, several looks per day, log what was worn, monthly stats.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { fa, faDate, markWorn, today, uid, unplan } from '@poosha/core';
import {
  MONTHS,
  WEEKDAYS,
  addToDay,
  entriesOn,
  monthGrid,
  monthStats,
  shiftMonth,
  toJalali,
} from '@poosha/core/calendar';
import { openStudio } from '../src/studio';
import { FlatLay } from '../src/shell';
import { useStore } from '../src/store';
import { C, IconBtn, Pic, Pill } from '../src/ui';

export default function Plan() {
  const { s, up, byId } = useStore();
  const now = toJalali(today());
  const [m, setM] = useState({ jy: now.jy, jm: now.jm });
  const [day, setDay] = useState<string | null>(null);
  const [adding, setAdding] = useState<'plan' | 'log' | null>(null);
  const weeks = monthGrid(m.jy, m.jm),
    st = monthStats(s, m.jy, m.jm);
  const close = () => {
    setDay(null);
    setAdding(null);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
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
        <Text style={{ fontSize: 16, fontWeight: '600' }}>تقویم</Text>
        <IconBtn n="plus" label="سفر تازه" onPress={() => router.push('/trip-new')} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconBtn n="back" label="ماه قبل" onPress={() => setM(shiftMonth(m.jy, m.jm, -1))} />
          <Text style={{ fontSize: 21, fontWeight: '700' }}>
            {MONTHS[m.jm - 1]} {fa(m.jy)}
          </Text>
          <View style={{ transform: [{ scaleX: -1 }] }}>
            <IconBtn n="back" label="ماه بعد" onPress={() => setM(shiftMonth(m.jy, m.jm, 1))} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          {WEEKDAYS.map((w) => (
            <Text key={w} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: C.muted }}>
              {w}
            </Text>
          ))}
        </View>
        {weeks.map((wk, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
            {wk.map((d, j) =>
              !d ? (
                <View key={j} style={{ flex: 1 }} />
              ) : (
                (() => {
                  const es = entriesOn(s, d),
                    t = d === today();
                  return (
                    <Pressable
                      key={d}
                      accessibilityLabel={faDate(d)}
                      onPress={() => setDay(d)}
                      style={{
                        flex: 1,
                        minHeight: 62,
                        backgroundColor: '#fff',
                        borderRadius: 10,
                        borderWidth: t ? 1.5 : 0,
                        borderColor: C.ink,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 3,
                      }}
                    >
                      <Text style={{ fontSize: 15, fontWeight: t ? '800' : '500' }}>{fa(toJalali(d).jd)}</Text>
                      <View style={{ height: 20 }}>{es[0] && <Pic g={byId(es[0].ids[0])} w={30} h={20} />}</View>
                      <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>
                        {es.slice(0, 3).map((p) => (
                          <View
                            key={p.id}
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: 3,
                              backgroundColor: p.worn ? C.ink : 'transparent',
                              borderWidth: p.worn ? 0 : 1.3,
                              borderColor: C.ink,
                            }}
                          />
                        ))}
                      </View>
                    </Pressable>
                  );
                })()
              ),
            )}
          </View>
        ))}
        <Text style={{ fontSize: 12, color: C.muted, marginTop: 6, textAlign: 'left' }}>● پوشیده · ○ برنامه</Text>

        <Text style={{ fontSize: 17, fontWeight: '700', marginTop: 20, marginBottom: 8, textAlign: 'left' }}>
          آمار {MONTHS[m.jm - 1]}
        </Text>
        <View style={{ backgroundColor: '#fff', padding: 14, gap: 8 }}>
          <Text style={{ textAlign: 'left' }}>
            {st.outfits
              ? `${fa(st.outfits)} استایل در ${fa(st.days)} روز ثبت شد.`
              : 'این ماه هنوز چیزی ثبت نشده. روی یک روز بزن و «پوشیدم» را ثبت کن.'}
          </Text>
          {st.most.length > 0 && (
            <>
              <Text style={{ fontWeight: '600', fontSize: 13, textAlign: 'left' }}>پرکاربردترین</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {st.most.map(({ g, n }) => (
                  <View key={g.id} style={{ width: 78, gap: 2 }}>
                    <Pic g={g} w={78} h={78} radius={8} />
                    <Text numberOfLines={1} style={{ fontSize: 12, textAlign: 'center' }}>
                      {g.name}
                    </Text>
                    <Text style={{ fontSize: 11, color: C.muted, textAlign: 'center' }}>{fa(n)} بار</Text>
                  </View>
                ))}
              </ScrollView>
            </>
          )}
          {st.least.length > 0 && (
            <>
              <Text style={{ fontWeight: '600', fontSize: 13, textAlign: 'left' }}>
                این ماه پوشیده نشد ({fa(st.unworn)})
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {st.least.map((g) => (
                  <View key={g.id} style={{ width: 78, gap: 2 }}>
                    <Pic g={g} w={78} h={78} radius={8} />
                    <Text numberOfLines={1} style={{ fontSize: 12, textAlign: 'center' }}>
                      {g.name}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </>
          )}
        </View>
      </ScrollView>

      <Modal visible={!!day} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)' }} onPress={close} />
        {day && (
          <View
            style={{
              backgroundColor: '#fff',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: 18,
              paddingBottom: 40,
              maxHeight: '80%',
            }}
          >
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', textAlign: 'left' }}>{faDate(day)}</Text>
              {entriesOn(s, day).length ? (
                entriesOn(s, day).map((p) => (
                  <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Pressable
                      accessibilityLabel="باز کردن استایل"
                      style={{ width: 60 }}
                      onPress={() => {
                        close();
                        openStudio(p.ids, { date: day, plan: p.id });
                      }}
                    >
                      <FlatLay ids={p.ids} byId={byId} height={70} />
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '600', textAlign: 'left' }}>{p.title}</Text>
                      <Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>
                        {p.worn ? 'پوشیده شد' : 'برنامه'}
                      </Text>
                    </View>
                    {!p.worn && day <= today() && (
                      <Pill small kind="outline" title="پوشیدم" onPress={() => up((x) => markWorn(x, p.ids, day))} />
                    )}
                    <IconBtn n="close" label="حذف" size={32} onPress={() => up((x) => unplan(x, p.id))} />
                  </View>
                ))
              ) : (
                <Text style={{ color: C.muted, textAlign: 'left' }}>برای این روز چیزی نیست.</Text>
              )}
              {!adding && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pill
                    small
                    title="+ برنامه از دفتر من"
                    disabled={!s.saved.length}
                    onPress={() => setAdding('plan')}
                    style={{ flex: 1 }}
                  />
                  {day <= today() && (
                    <Pill
                      small
                      kind="outline"
                      title="ثبت پوشیده"
                      disabled={!s.saved.length}
                      onPress={() => setAdding('log')}
                    />
                  )}
                </View>
              )}
              <Pill
                kind="outline"
                title="ساخت استایل برای این روز"
                onPress={() => {
                  close();
                  openStudio([], { date: day });
                }}
              />
              {adding &&
                s.saved.map((l) => (
                  <Pressable
                    key={l.id}
                    onPress={() => {
                      up((x) => (adding === 'log' ? markWorn(x, l.ids, day) : addToDay(x, day, l.ids, l.title, uid())));
                      setAdding(null);
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, backgroundColor: C.bg }}
                  >
                    <View style={{ width: 80 }}>
                      <FlatLay ids={l.ids} byId={byId} height={70} />
                    </View>
                    <Text style={{ flex: 1, fontWeight: '600', textAlign: 'left' }}>{l.title}</Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}
