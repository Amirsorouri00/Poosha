// Lookbook: saved looks as product flat-lays.
import { useEffect, useState } from 'react';
import { TextInput, Modal, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../../src/type';
import { openStudio, toggle, confirmRemoval } from '../../src/studio';
import { router, useLocalSearchParams } from 'expo-router';
import { fa, faDate, uid, unsaveLook } from '@poosha/core';
import { SUGGESTED, coverIds, createCollection, piecesIn, resolve, toggleEntry } from '@poosha/core/collection';
import { packingList } from '@poosha/core/trip';
import { FlatLay, Header } from '../../src/shell';
import { useStore } from '../../src/store';
import { C, IconBtn, Pill, Chip, st } from '../../src/ui';

export default function Lookbook() {
  const { s, up, byId } = useStore();
  const { section } = useLocalSearchParams<{ section?: 'looks' | 'cols' | 'trips' }>();
  const [view, setView] = useState<'looks' | 'cols' | 'trips'>(section ?? 'looks');
  useEffect(() => {
    if (section) setView(section);
  }, [section]);
  const [toCol, setToCol] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[] | null>(null),
    [oldest, setOldest] = useState(false);
  const [filter, setFilter] = useState('');
  const cols = s.collections ?? [];
  const newCol = (name: string, look?: string) => {
    const id = uid();
    up((x) => {
      const y = createCollection(x, name, id);
      return look ? toggleEntry(y, id, { kind: 'look', id: look }) : y;
    });
    return id;
  };
  const trips = s.trips ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
          <Text style={{ fontSize: 24, fontWeight: '600' }}>دفتر من</Text>
          <Text style={{ color: C.muted }}>{fa(s.saved.length)} استایل</Text>
        </View>
        <View style={{ flexDirection: 'row', backgroundColor: C.soft, borderRadius: 12, padding: 3, marginBottom: 12 }}>
          {(
            [
              ['looks', 'استایل‌ها'],
              ['cols', 'مجموعه‌ها'],
              ['trips', 'سفرها'],
            ] as const
          ).map(([k, l]) => (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === k }}
              onPress={() => setView(k)}
              style={{
                flex: 1,
                height: 34,
                borderRadius: 9,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: view === k ? '#fff' : 'transparent',
              }}
            >
              <Text style={{ fontWeight: view === k ? '600' : '400', color: view === k ? C.ink : C.muted }}>{l}</Text>
            </Pressable>
          ))}
        </View>
        {view === 'looks' && (
          <View style={{ gap: 10, marginBottom: 12 }}>
            <Pill title="ساخت استایل" icon="plus" onPress={() => openStudio()} />
            {s.saved.length > 0 && (
              <TextInput
                value={filter}
                onChangeText={setFilter}
                placeholder="جستجوی استایل یا لباس"
                style={{ backgroundColor: '#fff', textAlign: 'right', padding: 12, borderRadius: 14 }}
              />
            )}
            {!!s.saved.length && (
              <View style={st.wrap}>
                <Chip label={oldest ? 'قدیمی‌ترین' : 'جدیدترین'} onPress={() => setOldest(!oldest)} />
                <Chip
                  label={selected ? 'لغو' : 'انتخاب'}
                  on={!!selected}
                  onPress={() => setSelected(selected ? null : [])}
                />
                {selected && (
                  <Pill
                    small
                    kind="outline"
                    disabled={!selected.length}
                    title={'حذف ' + fa(selected.length)}
                    onPress={() =>
                      confirmRemoval('استایل‌های انتخاب‌شده حذف شوند؟', () => {
                        up((x) => selected.reduce(unsaveLook, x));
                        setSelected(null);
                      })
                    }
                  />
                )}
              </View>
            )}
          </View>
        )}
        {view === 'cols' ? (
          <View style={{ gap: 10 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {SUGGESTED.map((n) => (
                <Pill
                  key={n}
                  small
                  kind="outline"
                  title={'+ ' + n}
                  onPress={() => router.push({ pathname: '/collection', params: { id: newCol(n) } })}
                />
              ))}
            </ScrollView>
            {cols.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {cols.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => router.push({ pathname: '/collection', params: { id: c.id } })}
                    style={{ width: '48%', backgroundColor: '#fff', padding: 8, gap: 2 }}
                  >
                    {coverIds(s, c).length ? (
                      <FlatLay ids={coverIds(s, c)} byId={byId} height={150} />
                    ) : (
                      <View style={{ height: 150, backgroundColor: C.soft }} />
                    )}
                    <Text numberOfLines={1} style={{ fontWeight: '600', textAlign: 'left' }}>
                      {c.name}
                    </Text>
                    <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                      {fa(resolve(s, c).length)} مورد · {fa(piecesIn(s, c).length)} تکه
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={{ color: C.muted, textAlign: 'left' }}>
                کپسول کاری، کمد زمستانی یا هر مجموعه‌ای از استایل‌ها و لباس‌ها. یکی از بالا را بزن.
              </Text>
            )}
          </View>
        ) : view === 'trips' ? (
          <View style={{ gap: 10 }}>
            <Pill title="+ سفر تازه" onPress={() => router.push('/trip-new')} />
            {trips.length ? (
              trips.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => router.push({ pathname: '/trip', params: { id: t.id } })}
                  style={{ backgroundColor: '#fff', padding: 14, gap: 3 }}
                >
                  <Text style={{ fontWeight: '600', textAlign: 'left' }}>{t.title}</Text>
                  <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>
                    {faDate(t.stops[0].from, { day: 'numeric', month: 'long' })} تا{' '}
                    {faDate(t.stops[t.stops.length - 1].to, { day: 'numeric', month: 'long' })} · {fa(t.events.length)}{' '}
                    رویداد · {fa(packingList(s.wardrobe, t).length)} تکه
                  </Text>
                </Pressable>
              ))
            ) : (
              <Text style={{ color: C.muted, textAlign: 'left' }}>
                برای سفر چندشهره، استایل هر روز و فهرست چمدان را بساز.
              </Text>
            )}
          </View>
        ) : s.saved.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {(oldest ? [...s.saved].reverse() : s.saved)
              .filter((l) =>
                [l.title, l.notes, l.location, ...l.ids.map((id) => byId(id)?.name)].join(' ').includes(filter),
              )
              .map((l) => (
                <View
                  key={l.id}
                  style={{
                    width: '100%',
                    backgroundColor: selected?.includes(l.id) ? C.aiBg : '#fff',
                    padding: 14,
                    borderRadius: 20,
                  }}
                >
                  <Pressable
                    onPress={() => (selected ? setSelected(toggle(selected, l.id)) : openStudio(l.ids, { look: l.id }))}
                  >
                    <FlatLay ids={l.ids} byId={byId} height={210} />
                    <Text style={{ color: C.accent }}>
                      {selected ? (selected.includes(l.id) ? 'انتخاب شد' : 'انتخاب') : 'ویرایش و برنامه‌ریزی'}
                    </Text>
                  </Pressable>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: '600', textAlign: 'left' }}>
                      {l.title}
                    </Text>
                    <IconBtn
                      n="send"
                      label="هم‌رسانی در جامعه"
                      size={32}
                      onPress={() => router.push({ pathname: '/share', params: { look: l.id } })}
                    />
                    <IconBtn
                      n="dress"
                      label="پرو روی آواتار"
                      size={32}
                      onPress={() => router.push({ pathname: '/avatar', params: { ids: l.ids.join(',') } })}
                    />
                    <IconBtn n="bookmark" label="افزودن به مجموعه" size={32} onPress={() => setToCol(l.id)} />
                    <IconBtn
                      n="trash"
                      label="حذف"
                      size={32}
                      onPress={() => confirmRemoval('استایل حذف شود؟', () => up((x) => unsaveLook(x, l.id)))}
                    />
                  </View>
                </View>
              ))}
          </View>
        ) : (
          <View style={{ backgroundColor: '#fff', padding: 36, alignItems: 'center', gap: 12 }}>
            <Text style={{ color: C.muted, textAlign: 'center' }}>
              هنوز استایلی ذخیره نکرده‌ای. در امروز یا استایلیست، نشانه‌ی ذخیره را بزن.
            </Text>
            <Pill title="رفتن به امروز" onPress={() => router.navigate('/')} />
          </View>
        )}
      </ScrollView>
      <Modal visible={!!toCol} transparent animationType="slide" onRequestClose={() => setToCol(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)' }} onPress={() => setToCol(null)} />
        {toCol && (
          <View
            style={{
              backgroundColor: '#fff',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: 18,
              paddingBottom: 40,
              gap: 6,
            }}
          >
            <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'left' }}>افزودن به مجموعه</Text>
            {cols.map((c) => {
              const on = c.entries.some((e) => e.kind === 'look' && e.id === toCol);
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => up((x) => toggleEntry(x, c.id, { kind: 'look', id: toCol }))}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}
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
                  <Text style={{ flex: 1, textAlign: 'left' }}>{c.name}</Text>
                </Pressable>
              );
            })}
            <Text
              onPress={() => newCol('مجموعه‌ی تازه', toCol)}
              style={{ textDecorationLine: 'underline', marginTop: 6, textAlign: 'left' }}
            >
              + مجموعه‌ی تازه با همین
            </Text>
          </View>
        )}
      </Modal>
    </View>
  );
}
