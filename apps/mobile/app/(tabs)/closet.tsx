import { Strip, Search, useFrame, center } from '../../src/frame';
import { Wishlist } from '../wishlist';
import { openStudio, confirmRemoval } from '../../src/studio';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '../../src/type';

import { router } from 'expo-router';
import { INVENTORY, inventoryKind, COLORS, colorLabel, fa, removeGarment, type InventoryKind } from '@poosha/core';
import { useStore } from '../../src/store';
import { C, Chip, Icon, IconBtn, Pic, Pill, st } from '../../src/ui';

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
  const { dir, t, top, kind } = useFrame();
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
    <View style={{ flex: 1, paddingTop: top, direction: dir }}>
      <View style={{ flexDirection: 'row' }}>
        {(['closet', 'wish'] as const).map((k, i) => (
          <Pressable
            key={k}
            onPress={() => {
              setSel(null);
              setTab(k);
            }}
            style={[
              center,
              {
                flex: 1,
                height: 64,
                borderBottomWidth: tab === k ? 2 : 1,
                borderBottomColor: tab === k ? '#000' : C.line,
              },
            ]}
          >
            <Text
              style={{ fontSize: 18, fontWeight: tab === k ? '600' : '400', color: tab === k ? 'black' : '#454545' }}
            >
              {i ? t('Wishlist', 'آرزوها') : t('Closet', 'کمد')}
            </Text>
          </Pressable>
        ))}
      </View>
      {tab === 'wish' ? (
        <Wishlist embedded />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 178 }} keyboardShouldPersistTaps="handled">
          {q === null ? (
            <>
              <View style={[st.row, { height: 59, paddingHorizontal: 16, paddingTop: 14, gap: 7 }]}>
                <Pressable onPress={() => setSortOpen(!sortOpen)} style={{ flex: 1 }}>
                  <View style={[st.row, { gap: 3 }]}>
                    <Text style={{ fontSize: 14, fontWeight: '500' }}>
                      {t({ new: 'Newest', most: 'Most worn', least: 'Least worn', color: 'Color' }[sort], SORTS[sort])}
                    </Text>
                    <Icon n="chev" s={14} />
                  </View>
                  <Text style={{ fontSize: 12, color: '#999' }}>
                    {t(list.length + (list.length === 1 ? ' item' : ' items'), fa(list.length) + ' لباس')}
                  </Text>
                </Pressable>
                <IconBtn
                  n="search"
                  label={t('Search closet', 'جستجو')}
                  size={32}
                  onPress={() => {
                    setQ('');
                    setCat('all');
                    setFav(false);
                  }}
                />
                <IconBtn
                  n="sliders"
                  label={t('Filters', 'فیلتر')}
                  size={32}
                  on={fav}
                  onPress={() => setSortOpen(!sortOpen)}
                />
                <Text style={{ fontWeight: '500' }} onPress={() => setSel(sel ? null : [])}>
                  {sel ? t('Cancel', 'لغو') : t('Select', 'انتخاب')}
                </Text>
              </View>
              {sortOpen && (
                <View style={[st.wrap, { paddingHorizontal: 16, paddingVertical: 6 }]}>
                  {(Object.keys(SORTS) as Sort[]).map((k, i) => (
                    <Chip
                      key={k}
                      label={t(['Newest', 'Most worn', 'Least worn', 'Color'][i], SORTS[k])}
                      on={sort === k}
                      onPress={() => {
                        setSort(k);
                        setSortOpen(false);
                      }}
                    />
                  ))}
                  <Chip label={t('Favorites', 'محبوب‌ها')} on={fav} onPress={() => setFav(!fav)} />
                </View>
              )}
              <Strip active={cat} onPick={setCat} />
            </>
          ) : (
            <View style={[st.row, { padding: 16 }]}>
              <Search autoFocus value={q} onChangeText={setQ} placeholder={t('Search your Closet', 'جستجو در کمد')} />
              <IconBtn n="close" label="Close" bg={C.panel} onPress={() => setQ(null)} />
            </View>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2, paddingTop: 4 }}>
            {list.map((g) => (
              <Pressable
                key={g.id}
                style={{ width: '32.99%', paddingBottom: 18 }}
                onLongPress={() => setSel([g.id])}
                onPress={() =>
                  sel
                    ? setSel(sel.includes(g.id) ? sel.filter((a) => a !== g.id) : [...sel, g.id])
                    : router.push({ pathname: '/item', params: { id: g.id } })
                }
              >
                <Pic g={g} w="100%" h={166} />
                {sel && (
                  <View
                    style={[
                      center,
                      {
                        position: 'absolute',
                        top: 8,
                        start: 8,
                        borderRadius: 12,
                        width: 23,
                        height: 23,
                        backgroundColor: sel.includes(g.id) ? C.sel : '#ffffffcc',
                        borderWidth: 1,
                        borderColor: 'white',
                      },
                    ]}
                  >
                    {sel.includes(g.id) && <Icon n="check" s={14} c="white" />}
                  </View>
                )}
                <Text
                  numberOfLines={1}
                  style={{ paddingHorizontal: 6, marginTop: 10, fontWeight: '600', fontSize: 13 }}
                >
                  {g.brand || kind(inventoryKind(g))}
                </Text>
                <Text style={{ paddingHorizontal: 6, color: '#838383', fontSize: 12, marginTop: 3 }} numberOfLines={1}>
                  {g.name}
                </Text>
              </Pressable>
            ))}
          </View>
          {!list.length && (
            <View style={[center, { gap: 16, marginTop: 90 }]}>
              <Text style={st.muted}>
                {w.length ? t('No items found', 'چیزی پیدا نشد') : t('Your closet is empty', 'کمدت خالی است')}
              </Text>
              {!w.length && (
                <Pill title={t('Add to Closet', 'افزودن به کمد')} icon="plus" onPress={() => router.push('/add')} />
              )}
            </View>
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
            {t(sel.length + ' selected', fa(sel.length) + ' انتخاب شده')}
          </Text>
          <Pill
            small
            kind="white"
            title={t('Style', 'استایل')}
            disabled={!sel.length}
            onPress={() => openStudio(sel)}
          />
          <Pill
            small
            kind="white"
            icon="trash"
            title={t('Delete', 'حذف')}
            disabled={!sel.length}
            onPress={() =>
              confirmRemoval('لباس‌های انتخاب‌شده از کمد و استایل‌ها حذف شوند؟', () => {
                up((x) => sel.reduce(removeGarment, x));
                setSel(null);
              })
            }
          />
          <Pill small kind="ghostdark" title={t('Cancel', 'لغو')} onPress={() => setSel(null)} />
        </View>
      )}
    </View>
  );
}
