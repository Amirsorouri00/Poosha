// Collection page: looks and pieces in order, cover, reorder, rename, add, remove and share as text.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { CATEGORIES, fa } from '@poosha/core';
import {
  deleteCollection,
  moveEntry,
  piecesIn,
  removeEntry,
  renameCollection,
  resolve,
  setCover,
  shareText,
  toggleEntry,
  type Entry,
} from '@poosha/core/collection';
import { openStudio, confirmRemoval, shareText as sendText } from '../src/studio';
import { FlatLay } from '../src/shell';
import { useStore } from '../src/store';
import { C, Chip, IconBtn, Pic, Pill } from '../src/ui';

const Arrow = ({ t, label, onPress }: { t: string; label: string; onPress: () => void }) => (
  <Pressable
    accessibilityLabel={label}
    onPress={onPress}
    style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }}
  >
    <Text style={{ fontSize: 17 }}>{t}</Text>
  </Pressable>
);

export default function CollectionPage() {
  const { s, up, byId } = useStore();
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = (s.collections ?? []).find((x) => x.id === id);
  const [pick, setPick] = useState<'look' | 'item' | null>(null);
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(c?.name ?? ''),
    [note, setNote] = useState(c?.note ?? '');
  if (!c)
    return (
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text>این مجموعه پیدا نشد.</Text>
      </SafeAreaView>
    );
  const items = resolve(s, c);
  const isCover = (e: Entry) => (c.cover ? c.cover.kind === e.kind && c.cover.id === e.id : items[0]?.e === e);
  const Controls = ({ e }: { e: Entry }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Chip label={isCover(e) ? 'جلد' : 'جلد کن'} on={isCover(e)} onPress={() => up((x) => setCover(x, c.id, e))} />
      <View style={{ flex: 1 }} />
      <Arrow t="↑" label="بالاتر" onPress={() => up((x) => moveEntry(x, c.id, e, -1))} />
      <Arrow t="↓" label="پایین‌تر" onPress={() => up((x) => moveEntry(x, c.id, e, 1))} />
      <IconBtn n="close" label="برداشتن" size={34} onPress={() => up((x) => removeEntry(x, c.id, e))} />
    </View>
  );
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
        <Text style={{ fontSize: 16, fontWeight: '600' }}>{c.name}</Text>
        <IconBtn
          n="trash"
          label="حذف مجموعه"
          onPress={() =>
            confirmRemoval('مجموعه حذف شود؟', () => {
              up((x) => deleteCollection(x, c.id));
              router.back();
            })
          }
        />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}>
        {c.note ? <Text style={{ color: C.muted, textAlign: 'left' }}>{c.note}</Text> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pill small title="+ استایل" disabled={!s.saved.length} onPress={() => setPick('look')} />
          <Pill small kind="outline" title="+ لباس" onPress={() => setPick('item')} />
          <Pill
            small
            kind="outline"
            title="ویرایش"
            onPress={() => {
              setName(c.name);
              setNote(c.note ?? '');
              setEdit(true);
            }}
          />
          <Pill small kind="outline" title="اشتراک" disabled={!items.length} onPress={() => sendText(shareText(s, c))} />
        </ScrollView>
        <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'left' }}>
          {fa(items.length)} مورد · {fa(piecesIn(s, c).length)} تکه‌ی جدا
        </Text>
        {items.length ? (
          items.map((x) => (
            <View key={x.e.kind + x.e.id} style={{ backgroundColor: '#fff', padding: 12, gap: 8 }}>
              {'look' in x ? (
                <>
                  <Text style={{ fontWeight: '600', textAlign: 'left' }}>{x.look.title}</Text>
                  <Pressable onPress={() => openStudio(x.look.ids, { look: x.look.id })}>
                    <FlatLay ids={x.look.ids} byId={byId} height={200} />
                  </Pressable>
                </>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Pic g={x.item} w={56} h={56} radius={8} />
                  <Text style={{ flex: 1, textAlign: 'left' }}>
                    {x.item.name} <Text style={{ color: C.muted, fontSize: 12 }}>· {CATEGORIES[x.item.category]}</Text>
                  </Text>
                </View>
              )}
              <Controls e={x.e} />
            </View>
          ))
        ) : (
          <Text style={{ color: C.muted, textAlign: 'left' }}>هنوز خالی است. یک استایل ذخیره‌شده یا لباس اضافه کن.</Text>
        )}
      </ScrollView>

      <Modal
        visible={!!pick || edit}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setPick(null);
          setEdit(false);
        }}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)' }}
          onPress={() => {
            setPick(null);
            setEdit(false);
          }}
        />
        <View
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 18,
            paddingBottom: 40,
            maxHeight: '80%',
            gap: 10,
          }}
        >
          {edit ? (
            <>
              <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'left' }}>ویرایش مجموعه</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                maxLength={40}
                placeholder="نام"
                style={{ borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, textAlign: 'right' }}
              />
              <TextInput
                value={note}
                onChangeText={setNote}
                maxLength={140}
                placeholder="یادداشت (اختیاری)"
                style={{ borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, textAlign: 'right' }}
              />
              <Pill
                title="ذخیره"
                disabled={!name.trim()}
                onPress={() => {
                  up((x) => renameCollection(x, c.id, name, note));
                  setEdit(false);
                }}
              />
            </>
          ) : (
            <>
              <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'left' }}>
                {pick === 'look' ? 'افزودن استایل' : 'افزودن لباس'}
              </Text>
              <ScrollView
                contentContainerStyle={pick === 'item' ? { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } : { gap: 6 }}
              >
                {pick === 'look'
                  ? s.saved.map((l) => {
                      const on = c.entries.some((e) => e.kind === 'look' && e.id === l.id);
                      return (
                        <Pressable
                          key={l.id}
                          onPress={() => up((x) => toggleEntry(x, c.id, { kind: 'look', id: l.id }))}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10,
                            padding: 8,
                            backgroundColor: on ? C.soft : C.bg,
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
                          <View style={{ width: 70 }}>
                            <FlatLay ids={l.ids} byId={byId} height={60} />
                          </View>
                          <Text style={{ flex: 1, textAlign: 'left' }}>{l.title}</Text>
                        </Pressable>
                      );
                    })
                  : s.wardrobe.map((g) => {
                      const on = c.entries.some((e) => e.kind === 'item' && e.id === g.id);
                      return (
                        <Pressable
                          key={g.id}
                          accessibilityLabel={g.name}
                          accessibilityState={{ selected: on }}
                          onPress={() => up((x) => toggleEntry(x, c.id, { kind: 'item', id: g.id }))}
                          style={{ width: '31%', borderWidth: on ? 2 : 0, borderColor: C.ink }}
                        >
                          <Pic g={g} w="100%" h={90} />
                          <Text numberOfLines={1} style={{ fontSize: 11.5, textAlign: 'center' }}>
                            {g.name}
                          </Text>
                        </Pressable>
                      );
                    })}
              </ScrollView>
              <Pill title="تمام" onPress={() => setPick(null)} />
            </>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}
