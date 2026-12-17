// Trip page: per-day weather, an outfit per event (swap, change occasion, add events), packing checklist, add to calendar.
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { CATEGORIES, OCCASIONS, fa, faDate, planLook, uid, type Occasion } from '@poosha/core';
import { packingList, planTrip, removeTrip, swapEvent, upsertTrip, type Forecast, type Trip } from '@poosha/core/trip';
import { openStudio, confirmRemoval } from '../src/studio';
import { FlatLay } from '../src/shell';
import { useStore } from '../src/store';
import { loadFc } from '../src/tripfc';
import { C, Chip, IconBtn, Pic, Pill } from '../src/ui';

const EXTRA: Occasion[] = ['party', 'formal', 'work', 'cafe', 'gym'];

export default function TripPage() {
  const { s, up, byId } = useStore();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = (s.trips ?? []).find((t) => t.id === id);
  const [packing, packOnly] = useState(false),
    [category, setCategory] = useState(''),
    [published, setPublished] = useState(false);
  const [fc, setFc] = useState<Forecast>({});
  const [adding, setAdding] = useState<string | null>(null);
  useEffect(() => {
    if (id) loadFc(id).then(setFc);
  }, [id]);
  if (!trip)
    return (
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text>این سفر پیدا نشد.</Text>
      </SafeAreaView>
    );
  const save = (t: Trip) => up((x) => upsertTrip(x, t));
  const replan = (t: Trip, keep: string[]) => planTrip(s.wardrobe, t, fc, s.profile.taste, keep).trip;
  const { missing } = planTrip(
    s.wardrobe,
    trip,
    fc,
    s.profile.taste,
    trip.events.map((e) => e.id),
  );
  const pack = packingList(s.wardrobe, trip),
    packed = pack.filter((p) => trip.packed[p.g.id]).length;
  const days = [...new Set(trip.events.map((e) => e.date))].sort();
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
        <Text style={{ fontSize: 16, fontWeight: '600' }}>{trip.title}</Text>
        <IconBtn
          n="trash"
          label="حذف سفر"
          onPress={() =>
            confirmRemoval('سفر حذف شود؟', () => {
              up((x) => removeTrip(x, trip.id));
              router.back();
            })
          }
        />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
        <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>
          {trip.stops
            .map(
              (x) =>
                `${x.city} ${faDate(x.from, { day: 'numeric', month: 'short' })}–${faDate(x.to, { day: 'numeric', month: 'short' })}`,
            )
            .join(' · ')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pill
            small
            disabled={!pack.length}
            title={published ? 'در تقویم ثبت شد' : 'افزودن به تقویم'}
            icon="cal"
            onPress={() => {
              setPublished(true);
              up((x) =>
                trip.events.reduce(
                  (st, e) =>
                    trip.looks[e.id]?.length ? planLook(st, e.date, trip.looks[e.id], `${trip.title} · ${e.title}`) : st,
                  x,
                ),
              );
            }}
          />
          <Text style={{ color: C.muted, fontSize: 12.5 }}>
            {fa(pack.length)} تکه برای {fa(trip.events.length)} رویداد
          </Text>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          <Chip label="برنامه سفر" on={!packing} onPress={() => packOnly(false)} />
          <Chip label={'چمدان · ' + fa(packed) + ' / ' + fa(pack.length)} on={packing} onPress={() => packOnly(true)} />
        </View>
        {!packing &&
          days.map((d) => {
            const evs = trip.events.filter((e) => e.date === d),
              w = fc[evs[0].city]?.[d];
            return (
              <View key={d} style={{ gap: 8, marginTop: 8 }}>
                <Text style={{ fontWeight: '700', textAlign: 'left' }}>
                  {faDate(d)} · {evs[0].city}
                </Text>
                <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left', marginTop: -6 }}>
                  {w
                    ? `${w.label} · بیشینه ${fa(w.hiC)}° · کمینه ${fa(w.loC)}°${w.rain ? ' · باران' : ''}`
                    : 'بدون پیش‌بینی'}
                </Text>
                {evs.map((e) => (
                  <View key={e.id} style={{ backgroundColor: '#fff', padding: 14, borderRadius: 20, gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ flex: 1, fontWeight: '600', textAlign: 'left' }}>{e.title}</Text>
                      {trip.looks[e.id]?.length ? (
                        <IconBtn
                          n="swap"
                          label="استایل دیگر"
                          bg={C.soft}
                          size={34}
                          onPress={() => save(swapEvent(s.wardrobe, trip, e.id, fc, s.profile.taste))}
                        />
                      ) : null}
                      {evs.length > 1 && (
                        <IconBtn
                          n="close"
                          label="حذف رویداد"
                          size={34}
                          onPress={() => {
                            const { [e.id]: _, ...looks } = trip.looks;
                            save({ ...trip, events: trip.events.filter((x) => x.id !== e.id), looks });
                          }}
                        />
                      )}
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      {(['travel', 'daily', ...EXTRA] as Occasion[]).map((o) => (
                        <Chip
                          key={o}
                          label={OCCASIONS[o].label}
                          on={e.occasion === o}
                          onPress={() => {
                            const t = {
                              ...trip,
                              events: trip.events.map((x) =>
                                x.id === e.id ? { ...x, occasion: o, title: `${OCCASIONS[o].label} · ${x.city}` } : x,
                              ),
                            };
                            save(
                              replan(
                                t,
                                t.events.map((x) => x.id).filter((y) => y !== e.id),
                              ),
                            );
                          }}
                        />
                      ))}
                    </ScrollView>
                    <Pill
                      kind="outline"
                      small
                      title="ویرایش و پرو"
                      onPress={() =>
                        openStudio(trip.looks[e.id] ?? [], {
                          trip: trip.id,
                          event: e.id,
                          occasion: e.occasion,
                          title: e.title,
                        })
                      }
                    />
                    {trip.looks[e.id]?.length ? (
                      <FlatLay ids={trip.looks[e.id]} byId={byId} height={200} />
                    ) : (
                      <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>
                        {missing.find((m) => m.eventId === e.id)?.reason ?? 'برای این رویداد ترکیبی پیدا نشد.'}
                      </Text>
                    )}
                  </View>
                ))}
                <Text
                  onPress={() => setAdding(d)}
                  style={{ textDecorationLine: 'underline', fontSize: 13, textAlign: 'left' }}
                >
                  + رویداد دیگر در این روز
                </Text>
              </View>
            );
          })}
        {packing && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Chip label="همه" on={!category} onPress={() => setCategory('')} />
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <Chip key={k} label={v} on={category === k} onPress={() => setCategory(k)} />
            ))}
          </ScrollView>
        )}
        <Text style={{ fontSize: 17, fontWeight: '700', marginTop: 16, textAlign: 'left' }}>
          چمدان · {fa(packed)} از {fa(pack.length)}
        </Text>
        <View style={{ backgroundColor: '#fff', paddingHorizontal: 12 }}>
          {pack
            .filter((p) => !packing || !category || p.g.category === category)
            .map(({ g, uses }) => {
              const on = !!trip.packed[g.id];
              return (
                <Pressable
                  key={g.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => save({ ...trip, packed: { ...trip.packed, [g.id]: !on } })}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingVertical: 8,
                    borderBottomWidth: 1,
                    borderBottomColor: C.line,
                  }}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      borderWidth: 1.5,
                      borderColor: C.ink,
                      backgroundColor: on ? C.ink : 'transparent',
                    }}
                  />
                  <Pic g={g} w={40} h={40} radius={6} />
                  <Text style={{ flex: 1, textAlign: 'left', textDecorationLine: on ? 'line-through' : 'none' }}>
                    {g.name} <Text style={{ color: C.muted, fontSize: 12 }}>· {CATEGORIES[g.category]}</Text>
                  </Text>
                  <Text style={{ color: C.muted, fontSize: 12 }}>{fa(uses)} بار</Text>
                </Pressable>
              );
            })}
        </View>
      </ScrollView>
      <Modal visible={!!adding} transparent animationType="slide" onRequestClose={() => setAdding(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)' }} onPress={() => setAdding(null)} />
        {adding && (
          <View
            style={{
              backgroundColor: '#fff',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: 18,
              paddingBottom: 40,
              gap: 8,
            }}
          >
            <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'left' }}>{faDate(adding)}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
              {EXTRA.map((o) => (
                <Chip
                  key={o}
                  label={OCCASIONS[o].label}
                  onPress={() => {
                    const city = trip.events.find((x) => x.date === adding)!.city;
                    const t = {
                      ...trip,
                      events: [
                        ...trip.events,
                        { id: uid(), date: adding, city, occasion: o, title: `${OCCASIONS[o].label} · ${city}` },
                      ],
                    };
                    save(
                      replan(
                        t,
                        trip.events.map((x) => x.id),
                      ),
                    );
                    setAdding(null);
                  }}
                />
              ))}
            </View>
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}
