import { Pressable, View, Platform, TextInput, ScrollView, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { C, Icon, st } from './ui';
import { Text, useCopy } from './type';
import { INVENTORY, type InventoryKind } from '@poosha/core';
export const shadow = { boxShadow: '0px 7px 17px rgba(44,37,106,0.17), 0px 2px 6px rgba(35,32,63,0.06)' };
export const center = { alignItems: 'center' as const, justifyContent: 'center' as const };
export const enKinds: Record<InventoryKind, string> = {
  top: 'Tops',
  bottom: 'Bottoms',
  dress: 'Dresses',
  layer: 'Outerwear',
  shoes: 'Shoes',
  sandals: 'Sandals',
  bag: 'Bags',
  accessory: 'Accessories',
  jewelry: 'Jewelry',
  other: 'Other Pieces',
  suit: 'Suits',
};
export function useFrame() {
  const { top, bottom } = useSafeAreaInsets();
  const l = useCopy();
  return {
    ...l,
    kind: (k: InventoryKind) => (l.rtl ? INVENTORY[k] : enKinds[k]),
    top: top || (Platform.OS === 'web' ? 56 : 10),
    bottom: Math.max(26, bottom - 6),
  };
}
export function Circle({
  icon,
  label,
  onPress = () => router.back(),
  black = false,
  size = 44,
  dark = false,
  raised = true,
}: {
  icon: string;
  label: string;
  onPress?: () => void;
  black?: boolean;
  dark?: boolean;
  raised?: boolean;
  size?: number;
}) {
  return (
    <Pressable
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        center,
        raised && shadow,
        {
          height: size,
          width: size,
          borderRadius: size / 2,
          backgroundColor: black ? '#000' : dark ? '#2b2b2b' : '#ffffffed',
        },
      ]}
    >
      <Icon n={icon} s={size < 39 ? 17 : 20} c={black || dark ? 'white' : C.ink} />
    </Pressable>
  );
}
export function Grip() {
  return (
    <View
      style={{
        width: 34,
        height: 4,
        marginVertical: 10,
        alignSelf: 'center',
        borderRadius: 4,
        backgroundColor: '#98989888',
      }}
    />
  );
}
export function Search({ dark = false, style, ...p }: TextInputProps & { dark?: boolean }) {
  const { rtl } = useCopy();
  return (
    <View
      style={[
        st.row,
        { flex: 1, borderRadius: 32, backgroundColor: dark ? '#090909' : C.panel, height: 42, paddingHorizontal: 14 },
        style,
      ]}
    >
      <Icon n="search" s={18} c={dark ? '#fff' : '#888'} />
      <TextInput
        returnKeyType="search"
        placeholderTextColor={dark ? '#bbb' : '#848484'}
        {...p}
        style={{
          flex: 1,
          fontSize: 14,
          fontFamily: rtl ? 'Vazir' : 'Inter',
          color: dark ? '#fff' : C.ink,
          textAlign: rtl ? 'right' : 'left',
          height: 42,
          padding: 0,
          outlineWidth: 0,
        }}
      />
    </View>
  );
}
export function Strip({
  active,
  onPick,
  dark = false,
  all = false,
  leading,
}: {
  active: string;
  onPick: (k: InventoryKind | 'all') => void;
  dark?: boolean;
  all?: boolean;
  leading?: React.ReactNode;
}) {
  const { kind, t } = useFrame();
  const order: InventoryKind[] = [
    'top',
    'suit',
    'bottom',
    ...(dark ? (['shoes', 'sandals', 'layer'] as const) : (['layer', 'shoes', 'sandals'] as const)),
    'bag',
    'dress',
    'accessory',
    'jewelry',
    'other',
  ];
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: dark ? 20 : 16,
          paddingVertical: dark ? 14 : 10,
          gap: 7,
          alignItems: 'center',
        }}
      >
        {leading}
        {(all ? ['all' as const, ...order] : order).map((k) => (
          <Pressable
            key={k}
            onPress={() => onPick(k === active ? 'all' : k)}
            style={[
              center,
              {
                paddingHorizontal: dark ? 12 : 10,
                height: dark ? 40 : 26,
                borderRadius: 24,
                backgroundColor: dark ? (k === active ? 'white' : '#080808') : k === active ? 'black' : C.soft,
              },
            ]}
          >
            <Text
              style={{
                fontWeight: '400',
                fontSize: dark ? 14 : 12,
                color: dark ? (k === active ? 'black' : 'white') : k === active ? 'white' : 'black',
              }}
            >
              {k === 'all' ? t('All', 'همه') : kind(k)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
export function TitleBar({ title, action }: { title: string; action?: React.ReactNode }) {
  const { t, dir } = useFrame();
  return (
    <View style={[st.row, { height: 56, paddingHorizontal: 16, direction: dir }]}>
      <Circle icon="left" label={t('Back', 'بازگشت')} />
      <Text style={{ flex: 1, fontSize: 18, fontWeight: '600', textAlign: 'center' }}>{title}</Text>
      {action ?? <View style={{ width: 44 }} />}
    </View>
  );
}
