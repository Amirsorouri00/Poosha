import { Strip, Search, Circle, TitleBar, useFrame, center } from '../src/frame';
import { Icon, st } from '../src/ui';
// Wishlist on the phone: pieces you might buy, styled with your closet first. Prices only as typed; no alerts without a feed.
import { useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';

import { openStudio, shareText } from '../src/studio';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  INVENTORY,
  inventoryKind,
  inventoryFields,
  inventoryKinds,
  COLORS,
  OCCASIONS,
  fa,
  uid,
  type InventoryKind,
  type Occasion,
} from '@poosha/core';
import { addWish, asGarment, buyWish, fitWithCloset, parsePrice, removeWish } from '@poosha/core/wish';
import { FlatLay } from '../src/shell';
import { useStore } from '../src/store';
import { photoData } from '../src/intake';
import { C, Chip, IconBtn, Pic, Pill } from '../src/ui';

const input = { borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, textAlign: 'right' as const };

export default function WishlistPage() {
  return <Wishlist />;
}
export function Wishlist({ embedded = false }: { embedded?: boolean }) {
  const { id, add } = useLocalSearchParams<{ id?: string; add?: string }>();
  const [q, setQ] = useState(''),
    [category, setCategory] = useState(''),
    [sort, setSort] = useState(false),
    [confirm, ask] = useState(''),
    [brand, setBrand] = useState('');
  const [editing, setEditing] = useState('');
  const { s, up, byId } = useStore();
  const list = (s.wishlist ?? []).filter(
    (w) =>
      (!category || category === 'all' || category === inventoryKind(w)) &&
      [w.name, w.brand, w.merchant, INVENTORY[inventoryKind(w)]].join(' ').toLowerCase().includes(q.toLowerCase()),
  );
  if (sort) list.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  const [open, setOpen] = useState<string | null>(id ?? null);
  const [adding, setAdding] = useState(add === '1');
  const [name, setName] = useState(''),
    [cat, setCat] = useState<InventoryKind>('top'),
    [color, setColor] = useState('black');
  const [occ, setOcc] = useState<Occasion[]>(['daily']),
    [price, setPrice] = useState(''),
    [url, setUrl] = useState(''),
    [image, setImage] = useState<string>();
  const w = s.wishlist?.find((x) => x.id === open),
    fit = w ? fitWithCloset(s.wardrobe, w) : null;
  const by = (id: string) => (w && id === 'wish:' + w.id ? asGarment(w) : byId(id));
  let okUrl = !url;
  try {
    okUrl ||= ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {}
  const reset = () => {
    setEditing('');
    setBrand('');
    ask('');
    setName('');
    setCat('top');
    setColor('black');
    setOcc(['daily']);
    setPrice('');
    setUrl('');
    setImage(undefined);
  };

  const { t, dir, top, kind } = useFrame(),
    [search, show] = useState(false),
    [selected, select] = useState<string[] | null>(null);
  const recent = (s.recent ?? []).flatMap((id) => s.wishlist?.filter((w) => w.id === id) ?? []);
  const view = (id: string) => {
    ask('');
    setOpen(id);
    up((y) => ({ ...y, recent: [id, ...(y.recent ?? []).filter((a) => a !== id)].slice(0, 30) }));
  };
  const close = () => {
    setOpen(null);
    ask('');
    setAdding(false);
  };
  const styleItem = (id: string) => {
    close();
    router.push({ pathname: '/style-wish', params: { id } });
  };
  return (
    <View style={{ flex: 1, paddingTop: embedded ? 0 : top, direction: dir, backgroundColor: 'white' }}>
      {!embedded && <TitleBar title={t('Wishlist', 'آرزوها')} />}
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <Pill
          style={{ margin: 16 }}
          title={t('Add to Wishlist', 'افزودن به آرزوها')}
          icon="plus"
          onPress={() => {
            reset();
            setAdding(true);
          }}
        />
        {!!(recent.length || s.viewed?.length) && (
          <View style={{ marginHorizontal: 16 }}>
            <View style={[st.row, { justifyContent: 'space-between', marginVertical: 10 }]}>
              <Text style={st.h3}>{t('Recently viewed', 'اخیر')}</Text>
              <Text style={st.muted} onPress={() => router.push('/shops?tab=recent')}>
                {t('See all', 'همه')}
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {recent.map((x) => (
                <Pressable key={x.id} onPress={() => view(x.id)}>
                  <Pic g={asGarment(x)} w={96} h={120} />
                </Pressable>
              ))}
              {s.viewed?.map((x) => (
                <Pressable key={x.shop + x.id} onPress={() => router.push('/shops?tab=recent')}>
                  <Pic g={{ image: x.image }} w={96} h={120} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}
        <View style={[st.row, { paddingHorizontal: 16, height: 58, gap: 6 }]}>
          {search ? (
            <Search value={q} autoFocus onChangeText={setQ} placeholder={t('Search wishlist', 'جستجو در آرزوها')} />
          ) : (
            <Pressable onPress={() => setSort(!sort)} style={{ flex: 1 }}>
              <View style={st.row}>
                <Text style={{ fontWeight: '500' }}>{sort ? t('Price', 'قیمت') : t('Newest', 'جدیدترین')}</Text>
                <Icon n="chev" s={14} />
              </View>
              <Text style={{ fontSize: 12, color: '#999' }}>
                {list.length} {t('items', 'لباس')}
              </Text>
            </Pressable>
          )}
          <IconBtn
            n={search ? 'close' : 'search'}
            size={34}
            label="Search"
            onPress={() => {
              show(!search);
              setQ('');
            }}
          />
          <IconBtn n="sliders" size={34} label="Price" on={sort} onPress={() => setSort(!sort)} />
          <Text onPress={() => select(selected ? null : [])}>
            {selected ? t('Cancel', 'لغو') : t('Select', 'انتخاب')}
          </Text>
        </View>
        {!search && <Strip active={category} onPick={setCategory} />}
        {selected && (
          <Pill
            style={{ margin: 12 }}
            disabled={!selected.length}
            title={t('Style selected', 'استایل')}
            onPress={() => openStudio(selected.map((x) => 'wish:' + x))}
          />
        )}
        {list.map((x) => (
          <Pressable
            key={x.id}
            onPress={() =>
              selected
                ? select(selected.includes(x.id) ? selected.filter((a) => a !== x.id) : [...selected, x.id])
                : view(x.id)
            }
            style={[
              st.row,
              {
                marginHorizontal: 16,
                marginBottom: 6,
                gap: 12,
                backgroundColor: selected?.includes(x.id) ? '#e5ecff' : 'white',
              },
            ]}
          >
            <Pic g={asGarment(x)} w={136} h={140} />
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={{ fontWeight: '600' }}>{x.brand || kind(inventoryKind(x))}</Text>
              <Text numberOfLines={2} style={{ color: '#777', fontSize: 12 }}>
                {x.name}
              </Text>
              <Text style={{ fontSize: 12 }}>{x.price ? fa(x.price.toLocaleString('en')) + ' تومان' : ''}</Text>
              <View style={[st.row, { marginTop: 8 }]}>
                <Pill
                  small
                  style={{ backgroundColor: C.panel }}
                  kind="white"
                  icon="spark"
                  title={t('Style', 'استایل')}
                  onPress={() => styleItem(x.id)}
                />
                <IconBtn
                  n="bag"
                  bg={C.panel}
                  size={36}
                  label="Shop"
                  onPress={() => (x.url ? Linking.openURL(x.url) : view(x.id))}
                />
              </View>
            </View>
          </Pressable>
        ))}
        {!list.length && (
          <Text style={{ margin: 48, color: '#888', textAlign: 'center' }}>{t('No items yet', 'موردی پیدا نشد')}</Text>
        )}
      </ScrollView>
      <Modal visible={adding || !!w} transparent animationType="slide" onRequestClose={close}>
        <View style={{ direction: dir, flex: 1, backgroundColor: 'white', paddingTop: top }}>
          <View style={[st.row, { height: 58, paddingHorizontal: 16 }]}>
            <Circle label="Back" icon="left" onPress={close} />
            <View style={{ flex: 1 }} />
            {w && !adding && (
              <>
                <IconBtn n="share" label="Share" onPress={() => shareText([w.name, w.url].filter(Boolean).join(' '))} />
                <IconBtn
                  n="pencil"
                  label="Edit"
                  onPress={() => {
                    setEditing(w.id);
                    setName(w.name);
                    setBrand(w.brand ?? '');
                    setCat(inventoryKind(w));
                    setColor(w.color);
                    setOcc(w.occasions);
                    setPrice(w.price?.toString() ?? '');
                    setUrl(w.url ?? '');
                    setImage(w.image);
                    setAdding(true);
                  }}
                />
              </>
            )}
          </View>
          <ScrollView
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: adding ? 16 : 0, paddingBottom: 60, gap: adding ? 10 : 0 }}
          >
            {adding ? (
              <>
                <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'left' }}>
                  {t('Add to Wishlist', 'تکه‌ی آرزو')}
                </Text>
                <Pressable
                  onPress={async () => {
                    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
                    if (!r.canceled) setImage(await photoData(r.assets[0].uri, 512));
                  }}
                >
                  {image ? (
                    <Image source={{ uri: image }} style={{ width: 90, height: 90, borderRadius: 10 }} />
                  ) : (
                    <Text style={{ textDecorationLine: 'underline', textAlign: 'left' }}>
                      {t('Choose photo', 'عکس (اختیاری)')}
                    </Text>
                  )}
                </Pressable>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder={t('Name', 'نام')}
                  maxLength={60}
                  style={input}
                />
                <TextInput value={brand} onChangeText={setBrand} placeholder={t('Brand', 'برند')} style={input} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {inventoryKinds.map((k) => (
                    <Chip key={k} label={kind(k)} on={cat === k} onPress={() => setCat(k)} />
                  ))}
                </ScrollView>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {Object.keys(COLORS).map((k) => (
                    <Chip key={k} label={COLORS[k].label} on={color === k} onPress={() => setColor(k)} />
                  ))}
                </ScrollView>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
                  {(Object.keys(OCCASIONS) as Occasion[]).map((o) => (
                    <Chip
                      key={o}
                      label={OCCASIONS[o].label}
                      on={occ.includes(o)}
                      onPress={() => setOcc((x) => (x.includes(o) ? x.filter((y) => y !== o) : [...x, o]))}
                    />
                  ))}
                </View>
                <TextInput
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="number-pad"
                  placeholder="قیمت به تومان (اختیاری، خودت وارد کن)"
                  style={input}
                />
                <TextInput
                  value={url}
                  onChangeText={(t) => setUrl(t.trim())}
                  autoCapitalize="none"
                  keyboardType="url"
                  placeholder="https://… (اختیاری)"
                  style={[input, { textAlign: 'left' }]}
                />
                {!okUrl && (
                  <Text style={{ color: C.warn, fontSize: 12.5, textAlign: 'left' }}>
                    نشانی معتبر با https:// وارد کن.
                  </Text>
                )}
                {url && s.wishlist?.some((x) => x.url === url && x.id !== editing) ? (
                  <Text style={{ color: C.warn }}>این لینک قبلاً ذخیره شده است.</Text>
                ) : null}
                <Pill
                  title={t('Save', 'ذخیره')}
                  disabled={
                    !okUrl ||
                    !occ.length ||
                    !name.trim() ||
                    (!!url && s.wishlist?.some((x) => x.url === url && x.id !== editing))
                  }
                  onPress={() => {
                    up((x) =>
                      addWish(editing ? removeWish(x, editing) : x, {
                        ...(editing ? w : {}),
                        id: editing || uid(),
                        brand,
                        name,
                        ...inventoryFields(cat),
                        color,
                        occasions: occ,
                        image,
                        price: parsePrice(price),
                        url: url || undefined,
                      }),
                    );
                    setAdding(false);
                    setOpen(null);
                    setQ('');
                    setCategory('');
                  }}
                />
              </>
            ) : w && fit ? (
              <>
                <Pic g={asGarment(w)} w="100%" h={440} />
                <View style={{ padding: 16, gap: 10 }}>
                  <View style={[st.row, { marginBottom: 15 }]}>
                    <Pill
                      style={{ flex: 1, backgroundColor: C.panel, paddingHorizontal: 6 }}
                      kind="white"
                      icon="spark"
                      title={t('Style this item', 'استایل این لباس')}
                      onPress={() => styleItem(w.id)}
                    />
                    <Pill
                      style={{ flex: 1, paddingHorizontal: 6 }}
                      title={t('Shop', 'خرید')}
                      onPress={() => {
                        if (w.url) Linking.openURL(w.url);
                        else {
                          close();
                          router.push('/shops?category=' + w.category);
                        }
                      }}
                    />
                  </View>
                  {[
                    [t('Brand', 'برند'), w.brand],
                    [t('Name', 'نام'), w.name],
                    [t('Category', 'دسته'), kind(inventoryKind(w))],
                    [t('Price', 'قیمت'), w.price ? fa(w.price.toLocaleString('en')) + ' تومان' : '—'],
                    ['URL', w.url],
                  ].map(([k, v]) => (
                    <View
                      key={k}
                      style={[
                        st.row,
                        { minHeight: 53, paddingHorizontal: 15, borderBottomWidth: 1, borderColor: '#efefef' },
                      ]}
                    >
                      <Text style={{ color: '#999' }}>{k}</Text>
                      <Text numberOfLines={2} style={{ flex: 1, textAlign: 'right', fontWeight: '500' }}>
                        {v || '—'}
                      </Text>
                    </View>
                  ))}
                  <View style={st.row}>
                    <Pill
                      style={{ flex: 1, backgroundColor: C.soft }}
                      kind="white"
                      title={t('I own this', 'خریدم، به کمد ببر')}
                      onPress={() => ask('buy')}
                    />
                    <Pressable
                      style={[st.row, center, { flex: 1, height: 44, borderRadius: 24, backgroundColor: C.soft }]}
                      onPress={() => ask('remove')}
                    >
                      <Icon n="trash" c={C.danger} s={16} />
                      <Text style={{ color: C.danger }}>{t('Delete', 'حذف')}</Text>
                    </Pressable>
                  </View>
                  <Text style={[st.h3, { marginTop: 22 }]}>{t('Similar Suggestions', 'پیشنهادهای مشابه')}</Text>
                  <Pill
                    kind="outline"
                    icon="sliders"
                    title={t('Brand    ·    Price    ·    Sort', 'فیلترهای فروشگاه')}
                    onPress={() => {
                      close();
                      router.push('/shops?category=' + w.category);
                    }}
                  />
                  <View style={st.wrap}>
                    {fit.similar.map((g) => (
                      <Pressable
                        key={g.id}
                        style={{ width: '48%' }}
                        onPress={() => {
                          close();
                          router.push({ pathname: '/item', params: { id: g.id } });
                        }}
                      >
                        <Pic g={g} w="100%" h={210} />
                        <Text>{g.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {fit.looks.map((l) => (
                    <Pressable
                      key={l.id}
                      onPress={() => {
                        close();
                        openStudio(l.ids);
                      }}
                    >
                      <FlatLay ids={l.ids} byId={by} height={200} />
                    </Pressable>
                  ))}
                  <Pill
                    title={t('Ask Poosha', 'پرسش از استایلیست')}
                    onPress={() => {
                      close();
                      router.navigate({ pathname: '/stylist', params: { lock: 'wish:' + w.id } });
                    }}
                  />
                </View>
              </>
            ) : null}
          </ScrollView>
          {confirm && w && (
            <View style={{ position: 'absolute', inset: 0, backgroundColor: '#000a', justifyContent: 'flex-end' }}>
              <Pressable style={{ flex: 1 }} onPress={() => ask('')} />
              <View
                style={{
                  backgroundColor: 'white',
                  borderTopLeftRadius: 40,
                  borderTopRightRadius: 40,
                  padding: 22,
                  gap: 22,
                }}
              >
                <Text style={{ textAlign: 'center', fontSize: 16, lineHeight: 24 }}>
                  {confirm === 'buy'
                    ? t(
                        'By converting this item to owned, it will be removed from your wishlist.',
                        'با تأیید، این لباس از آرزوها حذف و به کمد اضافه می‌شود.',
                      )
                    : t('Delete from your wishlist?', 'از آرزوها حذف شود؟')}
                </Text>
                <View style={st.row}>
                  <Pill
                    style={{ flex: 1, backgroundColor: C.panel }}
                    kind="white"
                    title={t('Cancel', 'انصراف')}
                    onPress={() => ask('')}
                  />
                  <Pill
                    style={{ flex: 1 }}
                    title={confirm === 'buy' ? t('I own this', 'تأیید') : t('Delete', 'حذف')}
                    onPress={() => {
                      up((x) => (confirm === 'buy' ? buyWish(x, w.id, uid()) : removeWish(x, w.id)));
                      close();
                    }}
                  />
                </View>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}
