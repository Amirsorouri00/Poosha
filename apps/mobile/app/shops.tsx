import { useFrame, center, shadow, Circle, Search, TitleBar, Strip } from '../src/frame';
import { Icon } from '../src/ui';
import { pending } from '../src/intake';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, View } from 'react-native';

import { router, useLocalSearchParams } from 'expo-router';
import { type Category, type Garment } from '@poosha/core';
import {
  asWish,
  bookmark,
  brandsOf,
  isBookmarked,
  priceText,
  recommend,
  sourceText,
  STYLES,
  type ShopProduct,
} from '@poosha/core/shop';
import { asGarment, fitWithCloset, removeWish } from '@poosha/core/wish';
import { client, useStore } from '../src/store';
import { FlatLay } from '../src/shell';

import { openStudio, shareText, toggle } from '../src/studio';
import { Text } from '../src/type';
import { C, Chip, IconBtn, Pic, Pill, st } from '../src/ui';

const modes = { all: 'محصولات', picks: 'برای تو', brands: 'برندها', recent: 'اخیر' };
type Tab = keyof typeof modes;
const key = (p: ShopProduct) => p.shop + ':' + p.id;
const brandId = (p: ShopProduct) => p.shop + ':' + p.brandSlug;

export default function Shops() {
  return <Shop />;
}
export function Shop({ embedded = false }: { embedded?: boolean }) {
  const { t, dir, top } = useFrame(),
    [filters, filter] = useState(false),
    [active, focus] = useState(false);

  const { s, up, byId } = useStore(),
    p = useLocalSearchParams<{ tab?: Tab; q?: string; category?: Category; intake?: string }>();
  const [tab, setTab] = useState<Tab>(p.intake ? 'all' : (p.tab ?? 'all')),
    [products, setProducts] = useState<ShopProduct[]>([]),
    [loading, setLoading] = useState(true),
    [attempt, setAttempt] = useState(0);
  const [q, setQ] = useState(p.q ?? ''),
    [cat, setCat] = useState(p.category),
    [style, setStyle] = useState(''),
    [sale, setSale] = useState(false),
    [cheap, setCheap] = useState(false);
  const [brand, setBrand] = useState(''),
    [looks, setLooks] = useState(false),
    [open, setOpen] = useState<ShopProduct>(),
    [undo, setUndo] = useState('');
  const [feature, featureLook] = useState<ShopProduct>();
  const [limit, more] = useState(30);
  useEffect(() => {
    let active = true;
    setLoading(true);
    client.shops
      .products({ limit: 500 })
      .then((r) => {
        if (active) setProducts(r.products.filter((x) => x.available && !x.sample));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    const t = setTimeout(() => {
      if (active) setLoading(false);
    }, 5000);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [attempt]);
  const followed = s.profile.brands ?? [];
  const brands = useMemo(
    () =>
      brandsOf(products)
        .filter((b) => b.slug !== 'none')
        .sort(
          (a, b) => Number(followed.includes(b.shop + ':' + b.slug)) - Number(followed.includes(a.shop + ':' + a.slug)),
        ),
    [products, followed],
  );
  const picks = useMemo(
    () => (tab === 'picks' ? recommend(products, s.wardrobe, s.profile.styles, 24) : []),
    [tab, products, s.wardrobe, s.profile.styles],
  );
  const wished = (x: ShopProduct) => s.wishlist?.find((w) => w.id === asWish(x).id || (!!x.url && x.url === w.url));
  const recent = (s.viewed ?? []).flatMap((v) => products.filter((x) => key(v) === key(x)));
  const list = (tab === 'recent' ? recent : tab === 'picks' ? picks.map((a) => a.product) : products).filter(
    (x) =>
      (!brand || brandId(x) === brand) &&
      (!cat || x.category === cat) &&
      (!style || x.styles.includes(style)) &&
      (!sale || x.discount) &&
      [x.title, x.brand].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  );
  if (cheap) list.sort((a, b) => (a.priceFinal ?? Infinity) - (b.priceFinal ?? Infinity));
  const current = brands.find((b) => b.shop + ':' + b.slug === brand);
  function show(x: ShopProduct) {
    setOpen(x);
    setUndo('');
    up((y) => ({ ...y, viewed: [x, ...(y.viewed ?? []).filter((v) => key(v) !== key(x))].slice(0, 30) }));
  }
  function save(x: ShopProduct) {
    if (!isBookmarked(s, x)) {
      up((y) => bookmark(y, x));
      setUndo(asWish(x).id);
    }
  }
  function tryLook(x: ShopProduct, ids: string[] = []) {
    const wish = wished(x) ?? asWish(x);
    featureLook(undefined);
    save(x);
    setOpen(undefined);
    openStudio(ids.length ? ids.map((id) => (id.startsWith('wish:') ? 'wish:' + wish.id : id)) : ['wish:' + wish.id]);
  }
  const preview = (x: ShopProduct) => {
    const w = { ...asWish(x), addedAt: x.collectedAt },
      g = asGarment(w);
    return { fit: fitWithCloset(s.wardrobe, w), by: (id: string): Garment | undefined => (id === g.id ? g : byId(id)) };
  };
  const selected = open ? preview(open) : undefined;
  const reset = () => {
    setCat(undefined);
    setStyle('');
    setCheap(false);
    setSale(false);
    setQ('');
    more(30);
  };
  const localRecent = (s.recent ?? []).flatMap((id) => s.wishlist?.filter((w) => w.id === id) ?? []);

  const intake = !!p.intake,
    home = embedded && !active && !brand && !filters && !q && !sale && !cheap && !cat && !style && tab === 'all';
  const onBrand = (b: (typeof brands)[number]) => {
    setBrand(b.shop + ':' + b.slug);
    setLooks(true);
    filter(false);
    reset();
  };
  function heart(x: ShopProduct) {
    const v = wished(x);
    if (v) {
      up((y) => removeWish(y, v.id));
      setUndo('');
    } else save(x);
  }
  const toast = undo ? (
    <View
      style={[
        st.row,
        shadow,
        { position: 'absolute', top, left: 16, right: 16, backgroundColor: '#171717ef', padding: 16, borderRadius: 44 },
      ]}
    >
      <Text numberOfLines={3} style={{ flex: 1, color: 'white', fontSize: 13 }}>
        {s.wishlist?.find((x) => x.id === undo)?.name} {t('has been added to your wishlist!', 'به آرزوها اضافه شد')}
      </Text>
      <Pill
        small
        kind="ghostdark"
        title={t('Undo', 'بازگردانی')}
        onPress={() => {
          up((x) => removeWish(x, undo));
          setUndo('');
        }}
      />
      <IconBtn n="close" size={26} label="Close" c="white" onPress={() => setUndo('')} />
    </View>
  ) : null;
  const product = (x: ShopProduct, width: '49.6%' | '32.8%' | number = '49.6%') => (
    <Pressable
      key={key(x)}
      style={{ width, paddingBottom: 16 }}
      onPress={() => {
        if (intake && x.image) {
          pending.uris = [x.image];
          pending.multi = false;
          pending.seeds = [
            {
              category: x.category,
              name: x.title,
              brand: x.brand,
              color: x.color,
              price: x.priceFinal,
              occasions: x.occasions,
            },
          ];
          router.replace('/review');
        } else show(x);
      }}
    >
      <Pic
        g={{ ...x, name: x.title }}
        w="100%"
        bg={current ? 'white' : C.panel}
        h={intake ? 105 : typeof width === 'number' ? 184 : 268}
      />
      {!intake && (
        <Pressable
          style={{ position: 'absolute', top: 12, end: 12 }}
          accessibilityLabel={wished(x) ? 'Remove from wishlist' : 'Save to wishlist'}
          hitSlop={8}
          onPress={() => heart(x)}
        >
          <Icon n="heart" s={20} fill={wished(x) ? '#111' : '#939393'} c={wished(x) ? '#111' : '#939393'} />
        </Pressable>
      )}
      <View style={{ paddingTop: 7, paddingHorizontal: 3, gap: 3 }}>
        <Text numberOfLines={1} style={{ fontWeight: '500', fontSize: 13, color: intake ? 'white' : 'black' }}>
          {x.brand}
        </Text>
        <Text numberOfLines={1} style={{ color: '#888', fontSize: 12 }}>
          {x.title}
        </Text>
        {!!x.priceFinal && <Text style={{ fontSize: 11, color: '#888' }}>{priceText(x)}</Text>}
        {tab === 'picks' && <Text style={st.muted}>{picks.find((a) => a.product === x)?.why}</Text>}
      </View>
    </Pressable>
  );
  const grid = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 2 };
  const control = (name: string, fn: () => void, on = false, icon = 'chev') => (
    <Pressable
      onPress={fn}
      style={[
        st.row,
        center,
        shadow,
        { paddingHorizontal: 13, height: 36, borderRadius: 24, backgroundColor: on ? 'black' : 'white' },
      ]}
    >
      <Text style={{ color: on ? 'white' : 'black' }}>{name}</Text>
      <Icon n={icon} c={on ? 'white' : 'black'} s={14} />
    </Pressable>
  );
  const priceControls = (
    <View style={[st.row, { marginVertical: 16 }]}>
      <Circle label="Filters" icon="sliders" size={36} onPress={() => filter(!filters)} />
      {control(t('Brand', 'برند'), () => {
        setTab('brands');
        setBrand('');
        setOpen(undefined);
      })}
      {control(t('Price', 'قیمت'), () => setCheap(!cheap), cheap)}
      {control(t('Sort', 'مرتب‌سازی'), () => setCheap(!cheap))}
    </View>
  );
  const noFeed = (
    <View style={[center, { padding: 30, gap: 12 }]}>
      {loading ? (
        <ActivityIndicator />
      ) : (
        <>
          <Text style={{ color: '#888', textAlign: 'center' }}>
            {!products.length
              ? t('No current shop listings', 'کاتالوگ تازه در دسترس نیست')
              : t('No matching items', 'موردی پیدا نشد')}
          </Text>
          <Text
            style={{ color: intake ? 'white' : 'black' }}
            onPress={() => {
              reset();
              setAttempt(attempt + 1);
            }}
          >
            {t('Refresh', 'تلاش دوباره')}
          </Text>
        </>
      )}
    </View>
  );
  const search = (
    <View style={[st.row, { paddingHorizontal: 16, paddingTop: 6 }]}>
      {!embedded && !intake && <Circle icon="left" label="Back" />}
      <Search
        dark={intake}
        style={intake ? {} : { backgroundColor: 'white', ...shadow }}
        value={q}
        placeholder={
          intake
            ? t('Search by brand', 'جستجوی برند')
            : t('Products, brands, looks, people', 'محصول، برند، استایل یا افراد')
        }
        onChangeText={setQ}
        onFocus={() => focus(true)}
        onSubmitEditing={() => {
          focus(true);
          setTab('all');
        }}
      />
      {active || intake ? (
        <Circle
          icon="close"
          label="Close"
          dark={intake}
          onPress={() => {
            if (intake && !q) router.back();
            else {
              reset();
              focus(false);
              setTab('all');
            }
          }}
        />
      ) : (
        <View>
          <Circle icon="heart" label="Wishlist" onPress={() => router.push('/wishlist')} />
          {!!s.wishlist?.length && (
            <View
              style={[
                center,
                {
                  position: 'absolute',
                  top: -5,
                  end: -2,
                  backgroundColor: 'black',
                  width: 17,
                  height: 17,
                  borderRadius: 11,
                },
              ]}
            >
              <Text style={{ color: 'white', fontSize: 10 }}>{s.wishlist.length}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
  const keys = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 26, gap: 10 }}
    >
      <Circle icon="sliders" label="Filters" size={36} onPress={() => filter(!filters)} />
      {control(t('Sale', 'تخفیف'), () => setSale(!sale), sale, 'bag')}
      {control(
        t('Brand', 'برند'),
        () => {
          setTab(tab === 'brands' ? 'all' : 'brands');
          focus(false);
        },
        tab === 'brands',
      )}
      {control(t('Pairs with', 'ست با'), () => setTab(tab === 'picks' ? 'all' : 'picks'), tab === 'picks')}
      {control(t('Price', 'قیمت'), () => setCheap(!cheap), cheap)}
      {control(
        t('Reset', 'بازنشانی'),
        () => {
          reset();
          setTab('all');
          filter(false);
          focus(false);
        },
        false,
        'refresh',
      )}
    </ScrollView>
  );
  return (
    <View
      style={{
        flex: 1,
        direction: dir,
        paddingTop: top,
        backgroundColor: intake ? C.sheet : current ? C.panel : 'white',
      }}
    >
      {!current && tab !== 'recent' && search}
      {tab === 'recent' && !current && <TitleBar title={t('Recently viewed', 'تازه دیده‌شده‌ها')} />}
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 140 }}
      >
        {current ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Circle
                icon="left"
                label="Back"
                onPress={() => {
                  setBrand('');
                  setLooks(false);
                }}
              />
              <Circle
                icon="search"
                label="Search"
                onPress={() => {
                  setBrand('');
                  setLooks(false);
                  focus(true);
                  setQ(current.name);
                }}
              />
            </View>
            <View style={[center, { gap: 12, paddingTop: 10, paddingBottom: 18 }]}>
              <Text style={{ fontWeight: '600', fontSize: 26, letterSpacing: 2 }}>{current.name.toUpperCase()}</Text>
              <Pill
                small
                icon="heart"
                kind={followed.includes(brand) ? 'black' : 'white'}
                style={shadow}
                title={followed.includes(brand) ? t('Following', 'دنبال می‌کنی') : t('Follow', 'دنبال کردن')}
                onPress={() =>
                  up((y) => ({ ...y, profile: { ...y.profile, brands: toggle(y.profile.brands ?? [], brand) } }))
                }
              />
            </View>
            <View style={[st.row, shadow, { borderRadius: 28, backgroundColor: 'white', padding: 5 }]}>
              {[t('Looks', 'استایل‌ها'), t('Items', 'لباس‌ها')].map((l, i) => (
                <Pressable
                  key={l}
                  onPress={() => setLooks(!i)}
                  style={[
                    center,
                    { height: 42, flex: 1, borderRadius: 22, backgroundColor: looks === !i ? C.panel : 'white' },
                  ]}
                >
                  <Text style={{ fontWeight: '500' }}>{l}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : tab === 'recent' ? null : intake ? (
          <Strip
            dark
            active={cat ?? 'all'}
            onPick={(k) =>
              setCat(
                k === 'all' ? undefined : k === 'suit' ? 'layer' : k === 'other' || k === 'jewelry' ? 'accessory' : k,
              )
            }
          />
        ) : (
          keys
        )}
        {filters && !current && (
          <>
            <Strip
              active={cat ?? 'all'}
              onPick={(k) =>
                setCat(
                  k === 'all' ? undefined : k === 'suit' ? 'layer' : k === 'other' || k === 'jewelry' ? 'accessory' : k,
                )
              }
            />
            <ScrollView horizontal contentContainerStyle={{ padding: 14 }}>
              {STYLES.map((v) => (
                <Chip key={v} label={v} on={v === style} onPress={() => setStyle(style === v ? '' : v)} />
              ))}
            </ScrollView>
          </>
        )}
        {active && !intake && !current && (
          <View style={[st.wrap, { paddingHorizontal: 16, paddingBottom: 14 }]}>
            <Chip label={t('People', 'افراد')} onPress={() => router.push({ pathname: '/community', params: { q } })} />
            <Chip label={t('Looks', 'استایل‌ها')} onPress={() => router.push('/runway')} />
            {s.saved
              .filter((x) => q && x.title.includes(q))
              .map((l) => (
                <Chip key={l.id} label={l.title} onPress={() => openStudio(l.ids, { look: l.id })} />
              ))}
          </View>
        )}
        {home && (
          <View style={{ paddingTop: 28, gap: 14 }}>
            <Text style={[st.h3, { paddingHorizontal: 16 }]}>{t('Exclusively on Poosha', 'ویژه پوشا')}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 4, paddingHorizontal: 16 }}
            >
              {brands.slice(0, 12).map((b) => (
                <Pressable
                  key={b.shop + b.slug}
                  style={{ width: 158, height: 242, backgroundColor: C.panel }}
                  onPress={() => onBrand(b)}
                >
                  <Pic g={{ image: b.image }} w={158} h={202} />
                  <Text
                    numberOfLines={1}
                    style={{
                      position: 'absolute',
                      top: 60,
                      alignSelf: 'center',
                      letterSpacing: 1,
                      fontSize: 17,
                      fontWeight: '600',
                    }}
                  >
                    {b.name}
                  </Text>
                  <Pill
                    small
                    style={{ alignSelf: 'center', marginTop: -10 }}
                    title={t('TRY ON', 'پرو')}
                    onPress={() => onBrand(b)}
                  />
                </Pressable>
              ))}
              {!brands.length &&
                (
                  [
                    [t('Runway', 'نمایش استایل'), 'dress', '/runway'],
                    [t('Inspiration', 'الهام'), 'image', '/inspiration'],
                    [t('Community', 'جامعه پوشا'), 'me', '/community'],
                  ] as const
                ).map(([l, i, path], idx) => (
                  <Pressable
                    key={i}
                    style={[center, { width: 158, height: 242, backgroundColor: C.panel, gap: 18 }]}
                    onPress={() => router.push(path)}
                  >
                    {s.wardrobe[idx]?.image ? <Pic g={s.wardrobe[idx]} w={154} h={158} /> : <Icon n={i} s={42} w={1} />}
                    <Text style={{ fontSize: 16, fontWeight: '500' }}>{l}</Text>
                  </Pressable>
                ))}
            </ScrollView>
            <Pressable
              onPress={() => router.push('/shops?tab=recent')}
              style={[st.row, { paddingHorizontal: 16, justifyContent: 'space-between', marginTop: 16 }]}
            >
              <Text style={st.h3}>{t('Recently viewed', 'تازه دیده‌شده‌ها')}</Text>
              <Icon n="right" s={16} />
            </Pressable>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingHorizontal: 10 }}
            >
              {recent.map((x) => product(x, 139))}
              {localRecent.map((w) => (
                <Pressable key={w.id} onPress={() => router.push({ pathname: '/wishlist', params: { id: w.id } })}>
                  <Pic g={asGarment(w)} w={139} h={184} />
                  <Text numberOfLines={1} style={{ width: 139, marginTop: 6 }}>
                    {w.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {!recent.length && !localRecent.length && (
              <Text style={{ color: '#888', paddingHorizontal: 16 }}>
                {t('Items you view will appear here.', 'کالاهای دیده‌شده اینجا نمایش داده می‌شوند.')}
              </Text>
            )}
            <Text style={[st.h3, { padding: 16 }]}>{t('More of what you like', 'پیشنهاد برای تو')}</Text>
          </View>
        )}
        {tab === 'recent' && (
          <View style={[grid, { paddingHorizontal: 16 }]}>
            {localRecent.map((w) => (
              <Pressable
                key={w.id}
                style={{ width: '49%' }}
                onPress={() => router.push({ pathname: '/wishlist', params: { id: w.id } })}
              >
                <Pic g={asGarment(w)} w="100%" h={260} />
                <Text>{w.name}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {tab === 'brands' && !current ? (
          brands
            .filter((b) => b.name.toLowerCase().includes(q.toLowerCase()))
            .map((b) => (
              <Pressable key={b.shop + b.slug} style={[st.row, { padding: 16 }]} onPress={() => onBrand(b)}>
                <Pic g={{ image: b.image }} w={62} h={70} />
                <Text style={[st.h3, { flex: 1 }]}>{b.name}</Text>
                <Icon n="right" s={16} />
              </Pressable>
            ))
        ) : current && looks ? (
          <View style={{ padding: 16, gap: 16 }}>
            <Text style={{ marginTop: 18, fontSize: 16 }}>
              {t('Tap any look to try it on your avatar', 'برای پرو یک استایل را انتخاب کن')}
            </Text>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
              {list.slice(0, 15).map((x) => {
                const v = preview(x),
                  l = v.fit.looks[0];
                return (
                  <Pressable
                    style={{ width: 305, marginEnd: 12, backgroundColor: 'white', padding: 14 }}
                    key={key(x)}
                    onPress={() => featureLook(x)}
                  >
                    {l ? (
                      <FlatLay ids={l.ids} byId={v.by} height={450} />
                    ) : (
                      <Pic g={{ image: x.image }} w="100%" h={450} />
                    )}
                    <Pill title={t('Try on me', 'پرو و ویرایش')} onPress={() => tryLook(x, l?.ids)} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : (
          <View style={[grid, { paddingHorizontal: 16, marginTop: current ? 24 : 0 }]}>
            {list.slice(0, limit).map((x) => product(x, intake ? '32.8%' : '49.6%'))}
          </View>
        )}
        {!list.length && !(tab === 'recent' && localRecent.length > 0) && noFeed}
        {list.length > limit && <Pill kind="outline" title={t('More', 'بیشتر')} onPress={() => more(limit + 30)} />}
        {!intake && (
          <View style={[st.wrap, { padding: 16 }]}>
            <Chip label={t('Runway', 'نمایش استایل')} onPress={() => router.push('/runway')} />
            <Chip label={t('Inspiration', 'عکس الهام')} onPress={() => router.push('/inspiration')} />
            <Chip label={t('Community', 'جامعه پوشا')} onPress={() => router.push('/community')} />
            <Chip label={t('Wishlist', 'آرزوها')} onPress={() => router.push('/wishlist?add=1')} />
          </View>
        )}
        {intake && (
          <Pill
            kind="white"
            style={{ margin: 16 }}
            title={t('Add manually', 'دستی')}
            onPress={() => router.replace('/garment')}
          />
        )}
      </ScrollView>
      {!open && toast}
      <Modal visible={!!feature} animationType="slide" onRequestClose={() => featureLook(undefined)}>
        {feature &&
          (() => {
            const v = preview(feature),
              ids = v.fit.looks[0]?.ids ?? ['wish:' + asWish(feature).id];
            return (
              <View style={[center, { flex: 1, direction: dir, backgroundColor: 'white', paddingHorizontal: 30 }]}>
                <View style={{ width: '100%' }}>
                  <FlatLay ids={ids} byId={v.by} height={470} />
                </View>
                <View style={{ position: 'absolute', top, left: 16 }}>
                  <Circle label="Back" icon="left" onPress={() => featureLook(undefined)} />
                </View>
                <View style={{ position: 'absolute', bottom: 136, start: 16, gap: 12 }}>
                  {ids.map((id) => (
                    <Pressable
                      key={id}
                      onPress={() => {
                        featureLook(undefined);
                        if (id.startsWith('wish:')) show(feature);
                        else router.push({ pathname: '/item', params: { id } });
                      }}
                      style={shadow}
                    >
                      <Pic w={56} h={56} radius={12} bg="white" g={v.by(id)} />
                      <Text numberOfLines={1} style={{ width: 56, textAlign: 'center', fontSize: 10 }}>
                        {v.by(id)?.brand || v.by(id)?.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={{ position: 'absolute', bottom: 140, end: 16, gap: 15 }}>
                  <IconBtn n={wished(feature) ? 'check' : 'heart'} label="Wishlist" onPress={() => heart(feature)} />
                  <IconBtn n="share" label="Share" onPress={() => shareText(feature.title + ' ' + feature.url)} />
                  <IconBtn
                    n="refresh"
                    label="Next look"
                    onPress={() => featureLook(list[(list.indexOf(feature) + 1) % list.length])}
                  />
                </View>
                <Pill
                  style={{ position: 'absolute', bottom: 64, end: 16, height: 54 }}
                  title={t('Try on me', 'پرو روی من')}
                  onPress={() => tryLook(feature, ids)}
                />
              </View>
            );
          })()}
      </Modal>
      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(undefined)}>
        {open && selected && (
          <View style={{ flex: 1, direction: dir, backgroundColor: 'white' }}>
            <ScrollView contentContainerStyle={{ padding: 16, paddingTop: top, paddingBottom: 80, gap: 14 }}>
              <Pic g={{ image: open.image }} w="100%" h={405} bg="white" />
              <View style={{ alignItems: 'flex-end' }}>
                <Pill small icon="me" title={t('Try on', 'پرو')} onPress={() => tryLook(open)} />
              </View>
              <Text style={st.h3}>{open.brand}</Text>
              <Text style={{ fontSize: 16, lineHeight: 24 }}>{open.title}</Text>
              <Text>{priceText(open)}</Text>
              <Pill
                title={t('Shop', 'خرید در فروشگاه')}
                style={{ height: 56 }}
                onPress={() => Linking.openURL(open.url)}
              />
              <Text style={{ fontSize: 12, color: '#777' }}>{sourceText(open)}</Text>
              <Text style={[st.h3, { marginTop: 16 }]}>{t('Similar Suggestions', 'پیشنهادهای مشابه')}</Text>
              {priceControls}
              {filters && (
                <Strip
                  active={cat ?? 'all'}
                  onPick={(k) =>
                    setCat(
                      k === 'all'
                        ? undefined
                        : k === 'suit'
                          ? 'layer'
                          : k === 'other' || k === 'jewelry'
                            ? 'accessory'
                            : k,
                    )
                  }
                />
              )}
              <View style={grid}>
                {products
                  .filter((x) => key(x) !== key(open) && x.category === (cat || open.category))
                  .sort((a, b) => (cheap ? (a.priceFinal ?? Infinity) - (b.priceFinal ?? Infinity) : 0))
                  .slice(0, 10)
                  .map((x) => product(x))}
              </View>
              {selected.fit.looks.map((l) => (
                <Pressable key={l.id} onPress={() => tryLook(open, l.ids)}>
                  <FlatLay ids={l.ids} byId={selected.by} height={280} />
                </Pressable>
              ))}
              {selected.fit.similar.map((g) => (
                <Text key={g.id}>
                  {t('Already in your closet', 'مشابهش را داری')} · {g.name}
                </Text>
              ))}
            </ScrollView>
            <View style={[st.row, { position: 'absolute', left: 16, right: 16, top }]}>
              <Circle icon="left" label="Back" onPress={() => setOpen(undefined)} />
              <View style={{ flex: 1 }} />
              <Circle icon="share" label="Share" onPress={() => shareText(open.title + ' ' + open.url)} />
              <Circle
                icon={wished(open) ? 'check' : 'heart'}
                label={wished(open) ? 'Remove' : 'Save'}
                onPress={() => heart(open)}
              />
            </View>
            {toast}
          </View>
        )}
      </Modal>
    </View>
  );
}
