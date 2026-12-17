import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, TextInput, View, Share, Platform } from 'react-native';
import { router } from 'expo-router';
import { INVENTORY, inventoryKind, colorLabel, fa, type State } from '@poosha/core';
import { asGarment } from '@poosha/core/wish';
import { useStore } from './store';
import { Text } from './type';
import { C, Chip, Icon, IconBtn, Pic, Pill, st } from './ui';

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
    [cat, setCat] = useState(category ?? '');
  const list = all.filter(
    (g) =>
      g.id.startsWith('wish:') === wish &&
      (!cat || cat === inventoryKind(g)) &&
      [g.brand, g.name, INVENTORY[inventoryKind(g)], colorLabel(g.color)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#22131c77', direction: 'rtl' }}>
        <Pressable onPress={onClose} style={{ flex: 1 }} accessibilityLabel="انصراف" />
        <View
          style={{
            height: '86%',
            padding: 16,
            paddingBottom: 32,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            gap: 12,
            backgroundColor: C.bg,
          }}
        >
          <View style={st.row}>
            <IconBtn n="close" label="بستن" onPress={onClose} />
            <Text style={[st.h3, { flex: 1 }]}>انتخاب لباس</Text>
            {!ownedOnly && (
              <>
                <Chip label="کمد" on={!wish} onPress={() => setWish(false)} />
                <Chip label="آرزوها" on={wish} onPress={() => setWish(true)} />
              </>
            )}
          </View>
          <TextInput value={q} onChangeText={setQ} placeholder="نام، برند یا رنگ" style={st.input} />
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Chip label="همه" on={!cat} onPress={() => setCat('')} />
              {Object.entries(INVENTORY).map(([k, l]) => (
                <Chip key={k} label={l} on={k === cat} onPress={() => setCat(k)} />
              ))}
            </ScrollView>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={st.wrap}>
            {list.map((g) => (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ids.includes(g.id) }}
                key={g.id}
                onPress={() => set(toggle(ids, g.id))}
                style={{
                  width: '31%',
                  padding: 3,
                  borderRadius: 14,
                  backgroundColor: C.card,
                  borderWidth: 2,
                  borderColor: ids.includes(g.id) ? C.accent : 'transparent',
                }}
              >
                <Pic g={g} w="100%" h={99} radius={12} />
                <Text style={st.cap} numberOfLines={1}>
                  {g.name}
                </Text>
              </Pressable>
            ))}
            {!list.length && <Text style={st.muted}>چیزی پیدا نشد. دسته یا جستجو را تغییر بده.</Text>}
          </ScrollView>
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {ids.map((id) => (
                <Pressable key={id} onPress={() => set(toggle(ids, id))} style={{ marginEnd: 6 }}>
                  <Pic g={all.find((g) => g.id === id)} h={56} w={56} radius={12} />
                  <View style={{ position: 'absolute', top: 0, end: 0, backgroundColor: C.soft, borderRadius: 9 }}>
                    <Icon n="close" s={16} />
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <Pill title={'تأیید انتخاب · ' + fa(ids.length)} onPress={() => onDone(ids)} />
        </View>
      </View>
    </Modal>
  );
}
