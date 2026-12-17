import { Grip, Strip, Search, center, useFrame } from './frame';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, View, Share, Platform } from 'react-native';
import { router } from 'expo-router';
import { INVENTORY, inventoryKind, colorLabel, type State } from '@poosha/core';
import { asGarment } from '@poosha/core/wish';
import { useStore } from './store';
import { Text } from './type';
import { C, Icon, IconBtn, Pic, Pill, st } from './ui';

export function confirmRemoval(title: string, remove: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(title)) remove();
    return;
  }
  Alert.alert(title, undefined, [
    { text: 'انصراف', style: 'cancel' },
    { text: 'حذف', style: 'destructive', onPress: remove },
  ]);
}
export const openStudio = (ids: string[] = [], params: Record<string, string> = {}) =>
  router.push({ pathname: '/studio', params: { ids: ids.join(','), ...params } });
export const shareText = async (message: string) => {
  if (Platform.OS === 'web' && !navigator.share) {
    try {
      await navigator.clipboard.writeText(message);
      window.alert('متن کپی شد.');
    } catch {
      window.prompt('برای هم‌رسانی، متن را کپی کن', message);
    }
    return;
  }
  await Share.share({ message }).catch(() => {});
};
export const pieces = (s: State) => [...s.wardrobe, ...(s.wishlist ?? []).map(asGarment)];
export const toggle = (a: string[], v: string) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
export function Row({
  title,
  body,
  icon,
  onPress,
}: {
  title: string;
  body?: string;
  icon: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        st.row,
        { backgroundColor: pressed ? C.soft : C.card, padding: 14, borderRadius: 18, gap: 12 },
      ]}
    >
      <View style={{ backgroundColor: C.aiBg, padding: 10, borderRadius: 14 }}>
        <Icon n={icon} s={21} c={C.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', fontSize: 15 }}>{title}</Text>
        {body ? <Text style={{ fontSize: 12, color: C.muted }}>{body}</Text> : null}
      </View>
      <View style={{ transform: [{ scaleX: -1 }] }}>
        <Icon n="back" c={C.muted} s={16} />
      </View>
    </Pressable>
  );
}
export function Picker({
  selected,
  onDone,
  onClose,
  category,
  ownedOnly = false,
}: {
  selected: string[];
  onDone: (ids: string[]) => void;
  onClose: () => void;
  category?: string;
  ownedOnly?: boolean;
}) {
  const { s } = useStore(),
    all = pieces(s);
  const [ids, set] = useState(selected),
    [wish, setWish] = useState(false),
    [q, setQ] = useState(''),
    [cat, setCat] = useState(category || 'all');
  const list = all.filter(
    (g) =>
      g.id.startsWith('wish:') === wish &&
      (cat === 'all' || cat === inventoryKind(g)) &&
      [g.brand, g.name, INVENTORY[inventoryKind(g)], colorLabel(g.color)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );

  const [switching, switchTab] = useState(false),
    { dir, t, kind } = useFrame(),
    [fav, favorite] = useState(false);
  const shown = list.filter((g) => !fav || g.favorite);
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, direction: dir, justifyContent: 'flex-end', backgroundColor: '#0002' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Cancel" />
        <View
          style={{
            height: '92%',
            borderTopLeftRadius: 40,
            borderTopRightRadius: 40,
            backgroundColor: '#2d2d2f',
            paddingTop: 2,
          }}
        >
          <Grip />
          <View style={[st.row, { paddingHorizontal: 20, paddingTop: 6 }]}>
            <Search
              dark
              placeholder={
                wish ? t('Search your wishlist…', 'جستجو در آرزوها') : t('Search your closet…', 'جستجو در کمد')
              }
              value={q}
              onChangeText={setQ}
            />
          </View>
          <Strip
            all
            active={cat}
            dark
            onPick={setCat}
            leading={
              <IconBtn
                n="sliders"
                bg={fav ? C.sel : 'white'}
                label={t('Favorites', 'محبوب‌ها')}
                onPress={() => switchTab(!switching)}
              />
            }
          />
          {switching && (
            <View style={[st.row, { marginHorizontal: 18, marginBottom: 12 }]}>
              {!ownedOnly && (
                <Pill
                  kind="white"
                  small
                  title={wish ? t('Closet', 'کمد') : t('Wishlist', 'آرزوها')}
                  onPress={() => {
                    setWish(!wish);
                    favorite(false);
                    setCat('all');
                    setQ('');
                  }}
                />
              )}
              <Pill
                small
                kind={fav ? 'black' : 'white'}
                title={t('Favorites', 'محبوب‌ها')}
                onPress={() => favorite(!fav)}
              />
            </View>
          )}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0, maxHeight: '52%' }}
            contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 2 }}
          >
            {shown.map((g) => (
              <Pressable
                key={g.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ids.includes(g.id) }}
                onPress={() => set(toggle(ids, g.id))}
                style={{ width: '32.9%', backgroundColor: 'white', paddingBottom: 15 }}
              >
                <Pic g={g} w="100%" h={145} bg="white" />
                <Text
                  numberOfLines={1}
                  style={{ fontWeight: '600', paddingHorizontal: 12, fontSize: 13, marginTop: 8 }}
                >
                  {g.brand || kind(inventoryKind(g))}
                </Text>
                <Text numberOfLines={1} style={{ color: '#888', fontSize: 12, paddingHorizontal: 12, marginTop: 5 }}>
                  {g.name}
                </Text>
                {ids.includes(g.id) && (
                  <View
                    style={[
                      center,
                      {
                        position: 'absolute',
                        top: 9,
                        start: 9,
                        width: 24,
                        height: 24,
                        backgroundColor: C.sel,
                        borderRadius: 14,
                      },
                    ]}
                  >
                    <Icon n="check" c="white" s={15} />
                  </View>
                )}
              </Pressable>
            ))}
          </ScrollView>
          <View style={{ padding: 20, gap: 19 }}>
            {ids.length ? (
              <View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {ids.map((id) => (
                    <Pressable key={id} onPress={() => set(toggle(ids, id))}>
                      <Pic g={all.find((g) => g.id === id)} h={45} w={45} radius={9} />
                      <View
                        style={[
                          center,
                          {
                            backgroundColor: '#777a',
                            width: 16,
                            height: 16,
                            borderRadius: 9,
                            position: 'absolute',
                            top: 4,
                            start: 4,
                          },
                        ]}
                      >
                        <Icon n="close" c="white" s={11} />
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : (
              <Text style={{ fontSize: 13, color: '#999', textAlign: 'center', marginTop: 18 }}>
                {shown.length
                  ? t('Select items from your closet', 'لباس انتخاب کن')
                  : t('No matching items', 'چیزی پیدا نشد')}
              </Text>
            )}
            <Pill style={{ height: 40 }} kind="white" title={t('Done', 'تأیید انتخاب')} onPress={() => onDone(ids)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
