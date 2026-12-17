import { Wishlist } from '../wishlist';
import { openStudio, confirmRemoval } from '../../src/studio';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  INVENTORY,
  inventoryKinds,
  inventoryKind,
  COLORS,
  colorLabel,
  fa,
  removeGarment,
  type InventoryKind,
} from '@poosha/core';
import { useStore } from '../../src/store';
import { C, Chip, Icon, IconBtn, Pic, Pill, st, tap } from '../../src/ui';

type Sort = 'new' | 'most' | 'least' | 'color';
const SORTS: Record<Sort, string> = { new: 'جدیدترین', most: 'پرپوش‌ترین', least: 'کم‌پوش‌ترین', color: 'رنگ' };
const ORDER = Object.keys(COLORS);

export default function Closet() {
  const { s, up } = useStore();
  const [tab, setTab] = useState<'closet' | 'wish'>('closet');
  const [cat, setCat] = useState<InventoryKind | 'all'>('all');
  const [sort, setSort] = useState<Sort>('new');
  const [sortOpen, setSortOpen] = useState(false);
  const [q, setQ] = useState<string | null>(null);
  const [sel, setSel] = useState<string[] | null>(null);
  const [fav, setFav] = useState(false);
  const w = s.wardrobe;
  const list = w
    .filter(
      (g) =>
        (!fav || g.favorite) &&
        (cat === 'all' || inventoryKind(g) === cat) &&
        (!q ||
          (g.name + INVENTORY[inventoryKind(g)] + colorLabel(g.color) + (g.brand ?? ''))
            .toLowerCase()
            .includes(q.toLowerCase())),
    )
    .sort((a, b) =>
      sort === 'new'
        ? b.createdAt.localeCompare(a.createdAt)
        : sort === 'most'
          ? b.wearCount - a.wearCount
          : sort === 'least'
            ? a.wearCount - b.wearCount
            : ORDER.indexOf(a.color) - ORDER.indexOf(b.color),
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={{ flexDirection: 'row', paddingHorizontal: 16 }}>
        {(
          [
            ['closet', 'کمد'],
            ['wish', 'آرزوها'],
          ] as const
        ).map(([k, l]) => (
          <Pressable
            key={k}
            onPress={() => {
              tap();
              setSel(null);
              setTab(k);
            }}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderBottomWidth: tab === k ? 2 : 1,
              borderBottomColor: tab === k ? C.ink : C.line,
            }}
          >
            <Text
              style={{
                textAlign: 'center',
                fontSize: 15,
                fontWeight: tab === k ? '700' : '400',
                color: tab === k ? C.ink : '#9a9a9a',
              }}
            >
              {l}
            </Text>
          </Pressable>
        ))}
      </View>
      {tab === 'wish' ? (
        <Wishlist embedded />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <View style={{ padding: 16, paddingBottom: 0 }}>
            <Pill title="افزودن به کمد" icon="plus" onPress={() => router.push('/add')} />
          </View>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingHorizontal: 16,
              paddingTop: 14,
              paddingBottom: 6,
              zIndex: 2,
            }}
          >
            <View>
              <Pressable
                onPress={() => setSortOpen((o) => !o)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
              >
                <Text style={{ fontWeight: '600', fontSize: 14.5 }}>{SORTS[sort]}</Text>
                <Icon n="chev" s={16} />
              </Pressable>
              <Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>{fa(list.length)} لباس</Text>
              {sortOpen && (
                <View
                  style={{
                    position: 'absolute',
                    top: 44,
                    start: 0,
                    backgroundColor: '#fff',
                    borderRadius: 14,
                    padding: 6,
                    width: 170,
                    shadowColor: '#000',
                    shadowOpacity: 0.14,
                    shadowRadius: 20,
                    elevation: 8,
                  }}
                >
                  {(Object.keys(SORTS) as Sort[]).map((k) => (
                    <Pressable
                      key={k}
                      onPress={() => {
                        setSort(k);
                        setSortOpen(false);
                      }}
                      style={{ padding: 10, borderRadius: 10, backgroundColor: k === sort ? C.soft : 'transparent' }}
                    >
                      <Text style={{ textAlign: 'left' }}>{SORTS[k]}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
            <View style={{ flexDirection: 'row' }}>
              <IconBtn n="heart" label="محبوب‌ها" on={fav} onPress={() => setFav(!fav)} />
              <IconBtn n="search" label="جستجو" on={q !== null} onPress={() => setQ(q === null ? '' : null)} />
              <IconBtn n="select" label="انتخاب" on={!!sel} onPress={() => setSel(sel ? null : [])} />
            </View>
          </View>
          {q !== null && (
            <TextInput
              autoFocus
              style={[st.input, { marginHorizontal: 16, marginBottom: 8 }]}
              value={q}
              onChangeText={setQ}
              placeholder="جستجو با نام، رنگ یا برند…"
            />
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16 }}
          >
            <Chip label="همه" on={cat === 'all'} onPress={() => setCat('all')} />
            {inventoryKinds.map((c) => {
              const n = w.filter((g) => inventoryKind(g) === c).length;
              return n ? (
                <Chip
                  key={c}
                  label={INVENTORY[c]}
                  count={fa(n)}
                  on={cat === c}
                  onPress={() => setCat(cat === c ? 'all' : c)}
                />
              ) : null;
            })}
          </ScrollView>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10, paddingTop: 12, rowGap: 12 }}>
            {list.map((g) => {
              const on = sel?.includes(g.id);
              return (
                <Pressable
                  key={g.id}
                  style={{ width: '50%', paddingHorizontal: 6 }}
                  onPress={() => {
                    tap();
                    if (sel) setSel(on ? sel.filter((x) => x !== g.id) : [...sel, g.id]);
                    else router.push({ pathname: '/item', params: { id: g.id } });
                  }}
                >
                  <Pic g={g} w="100%" h={140} radius={14} />
                  {g.sample && (
                    <Text
                      style={{
                        position: 'absolute',
                        top: 6,
                        start: 8,
                        fontSize: 10,
                        backgroundColor: '#fff',
                        paddingHorizontal: 6,
                        borderRadius: 6,
                        overflow: 'hidden',
                      }}
                    >
                      نمونه
                    </Text>
                  )}
                  {sel && (
                    <View
                      style={{
                        position: 'absolute',
                        top: 6,
                        end: 8,
                        width: 20,
                        height: 20,
                        borderRadius: 10,
                        borderWidth: 1.5,
                        borderColor: on ? C.sel : '#fff',
                        backgroundColor: on ? C.sel : '#00000026',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {on && <Icon n="check" s={12} c="#fff" w={2.6} />}
                    </View>
                  )}
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 14, fontWeight: '700', paddingTop: 6, paddingHorizontal: 4, textAlign: 'left' }}
                  >
                    {g.brand || INVENTORY[inventoryKind(g)]}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 11, color: C.muted, paddingHorizontal: 4, textAlign: 'left' }}
                  >
                    {g.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {!list.length && (
            <Text style={[st.muted, { textAlign: 'center', margin: 40 }]}>
              {w.length ? 'چیزی پیدا نشد.' : 'کمدت خالی است. از عکس‌هایت شروع کن؛ پوشا هر لباس را جدا و تمیز می‌کند.'}
            </Text>
          )}
        </ScrollView>
      )}
      {sel && (
        <View
          style={{
            position: 'absolute',
            bottom: 100,
            left: 12,
            right: 12,
            backgroundColor: C.ink,
            borderRadius: 22,
            padding: 8,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Text style={{ color: '#fff', flex: 1, paddingStart: 10, textAlign: 'left' }}>
            {fa(sel.length)} انتخاب شده
          </Text>
          <Pill small kind="white" title="استایل" disabled={!sel.length} onPress={() => openStudio(sel)} />
          <Pill
            small
            kind="white"
            icon="trash"
            title="حذف"
            disabled={!sel.length}
            onPress={() =>
              confirmRemoval('لباس‌های انتخاب‌شده از کمد و استایل‌ها حذف شوند؟', () => {
                up((x) => sel.reduce(removeGarment, x));
                setSel(null);
              })
            }
          />
          <Pill small kind="ghostdark" title="لغو" onPress={() => setSel(null)} />
        </View>
      )}
    </SafeAreaView>
  );
}
