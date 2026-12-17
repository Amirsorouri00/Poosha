import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './type';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Svg, { Path } from 'react-native-svg';
import { colorHex, type Garment, type Look } from '@poosha/core';
import { icons, radius } from '@poosha/ui';

export const C = {
  bg: '#ffffff',
  card: '#fff',
  ink: '#080808',
  muted: '#797979',
  line: '#eaeaea',
  soft: '#f2f2f2',
  panel: '#f1f1f1',
  accent: '#000000',
  gold: '#76522b',
  danger: '#bc4140',
  warn: '#974415',
  aiBg: '#f1f1f1',
  aiInk: '#161616',
  sel: '#3154ef',
  sheet: '#141414',
  ok: '#246548',
};
const extra: Record<string, string> = {
  bag: 'M4 8h16l1 13H3z M9 9V6a3 3 0 016 0v3 M9 12q3 4 6 0',
  closet: 'M8 3 2 6 3.5 11 7 10v11h10V10l3.5 1L22 6l-6-3a4 4 0 01-8 0Z',
  sliders: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 4v4m10 2v4M9 16v4',
  left: 'M15 5l-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  moon: 'M20 14A9 9 0 1110 3q-2 12 10 11Z',
  pin: 'M12 22S4 14 4 9a8 8 0 1116 0q0 5-8 13zM12 12a3 3 0 100-6 3 3 0 100 6',
  mic: 'M9 6a3 3 0 016 0v6a3 3 0 01-6 0zM5 11a7 7 0 0014 0M12 18v4',
  gear: 'M10 2h4l1 3 2 1 3-.5 2 3.5-2 2v2l2 2-2 3.5-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5L2 15l2-2v-2L2 9l2-3.5 3 .5 2-1zM12 16a4 4 0 100-8 4 4 0 100 8Z',
  refresh: 'M21 11a9 9 0 10-2 7M21 4v7h-7',
  share: 'M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2',
};
export const tap = () => Haptics.selectionAsync().catch(() => {});

export const Icon = ({
  n,
  s = 22,
  c = C.ink,
  w = 1.6,
  fill = 'none',
}: {
  n: string;
  s?: number;
  c?: string;
  w?: number;
  fill?: string;
}) => (
  <Svg
    width={s}
    height={s}
    viewBox="0 0 24 24"
    fill={fill}
    stroke={c}
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <Path d={extra[n] ?? icons[n]} />
  </Svg>
);

/** Garment on a light-grey panel (v2): cut-out photo contained, or a colour swatch. */
export function Pic({
  g,
  w = 80,
  h,
  bg = C.panel,
  radius: r = 0,
}: {
  g?: Partial<Garment>;
  w?: number | `${number}%`;
  h?: number;
  bg?: string;
  radius?: number;
}) {
  const W = typeof w === 'number' ? w : undefined;
  const H = h ?? (W ? (W * 6) / 5 : 140);
  const box = {
    width: w,
    height: H,
    backgroundColor: bg,
    borderRadius: r,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    overflow: 'hidden' as const,
  };
  if (!g) return <View style={box} />;
  if (g.image)
    return (
      <View style={box}>
        <Image
          source={{ uri: g.image }}
          style={{ width: '97%', height: '97%' }}
          contentFit="contain"
          transition={150}
        />
      </View>
    );
  return (
    <View style={box} accessibilityLabel={g.name}>
      <View
        style={{
          width: Math.min(32, H * 0.42),
          height: Math.min(32, H * 0.42),
          borderRadius: 18,
          backgroundColor: colorHex(g.color ?? 'grey'),
          borderWidth: 1,
          borderColor: C.line,
        }}
      />
      {H > 68 && bg === 'transparent' && (
        <Text numberOfLines={2} style={[st.cap, { paddingHorizontal: 6 }]}>
          {g.name || 'بدون عکس'}
        </Text>
      )}
    </View>
  );
}
export const Pill = ({
  title,
  onPress,
  kind = 'black',
  icon,
  disabled,
  small,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'black' | 'white' | 'outline' | 'ghostdark';
  icon?: string;
  disabled?: boolean;
  small?: boolean;
  style?: object;
}) => {
  const fg = kind === 'black' || kind === 'ghostdark' ? '#fff' : C.ink;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        st.pill,
        small && { minHeight: 38, height: undefined, paddingHorizontal: 12, paddingVertical: 8 },
        kind === 'white' && { backgroundColor: '#fff' },
        kind === 'outline' && { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
        kind === 'ghostdark' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#ffffff66' },
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.8 },
        style,
      ]}
    >
      {icon ? <Icon n={icon} s={small ? 16 : 18} c={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '500', fontSize: small ? 13 : 15, flexShrink: 1, textAlign: 'center' }}>
        {title}
      </Text>
    </Pressable>
  );
};
export const IconBtn = ({
  n,
  onPress,
  label,
  on,
  bg,
  c,
  size = 40,
}: {
  n: string;
  onPress: () => void;
  label: string;
  on?: boolean;
  bg?: string;
  c?: string;
  size?: number;
}) => (
  <Pressable
    accessibilityLabel={label}
    hitSlop={4}
    onPress={() => {
      tap();
      onPress();
    }}
    style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: bg ?? (on ? C.soft : 'transparent'),
    }}
  >
    <Icon n={n} s={n === 'heart' ? 23 : 20} fill={on && n === 'heart' ? 'black' : 'none'} c={c ?? C.ink} />
  </Pressable>
);
export const Btn = ({
  title,
  onPress,
  kind = 'primary',
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
}) => (
  <Pressable
    accessibilityRole="button"
    disabled={disabled}
    onPress={() => {
      tap();
      onPress();
    }}
    style={({ pressed }) => [
      st.btn,
      kind === 'ghost' && { backgroundColor: C.soft },
      kind === 'danger' && st.danger,
      (pressed || disabled) && { opacity: 0.6 },
    ]}
  >
    <Text style={{ color: kind === 'primary' ? '#fff' : kind === 'danger' ? C.danger : C.ink, fontWeight: '600' }}>
      {title}
    </Text>
  </Pressable>
);
export const Chip = ({
  label,
  on,
  onPress,
  count,
}: {
  label: string;
  on?: boolean;
  onPress: () => void;
  count?: string;
}) => (
  <Pressable
    onPress={() => {
      tap();
      onPress();
    }}
    style={[st.chip, on && { backgroundColor: C.accent }]}
  >
    <Text style={{ color: on ? '#fff' : C.ink, fontSize: 13 }}>
      {label}
      {count ? <Text style={{ color: on ? '#ffffffb3' : C.muted, fontSize: 11 }}> {count}</Text> : null}
    </Text>
  </Pressable>
);
export function LookCard({
  look,
  byId,
  children,
}: {
  look: Look;
  byId: (id: string) => Garment | undefined;
  children?: React.ReactNode;
}) {
  return (
    <View style={st.card}>
      <View style={st.row}>
        <Text style={[st.h3, { flex: 1 }]}>{look.title}</Text>
        <Text style={[st.src, look.source === 'ai' && { backgroundColor: C.aiBg, color: C.aiInk }]}>
          {look.source === 'ai' ? 'هوش مصنوعی' : look.source === 'rules' ? 'قواعد محلی' : 'دستی'}
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
        {look.ids.map((id) => {
          const g = byId(id);
          return g ? (
            <View key={id} style={{ marginEnd: 8, width: 78 }}>
              <Pic g={g} w={78} radius={8} />
              <Text numberOfLines={1} style={st.cap}>
                {g.name}
              </Text>
            </View>
          ) : null;
        })}
      </ScrollView>
      {look.reason ? <Text style={st.muted}>{look.reason}</Text> : null}
      {children ? <View style={[st.row, { marginTop: 10, flexWrap: 'wrap' }]}>{children}</View> : null}
    </View>
  );
}
export const Screen = ({ children }: { children: React.ReactNode }) => (
  <ScrollView
    style={{ flex: 1, backgroundColor: C.bg }}
    contentContainerStyle={{ padding: 16, paddingBottom: 130 }}
    automaticallyAdjustKeyboardInsets
    keyboardShouldPersistTaps="handled"
  >
    {children}
  </ScrollView>
);

export const st = StyleSheet.create({
  h1: { fontSize: 19, fontWeight: '700', color: C.ink, textAlign: 'left' },
  h3: { fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'left' },
  muted: { color: C.muted, textAlign: 'left' },
  cap: { fontSize: 12, color: C.muted, marginTop: 4, textAlign: 'center' },
  label: { color: C.muted, marginTop: 16, marginBottom: 6, textAlign: 'left' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.card,
    padding: 16,
    marginVertical: 8,
  },
  chip: { paddingVertical: 7, paddingHorizontal: 11, borderRadius: 999, backgroundColor: C.soft, marginEnd: 6 },
  pill: {
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 999,
    backgroundColor: C.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: C.accent,
    alignItems: 'center',
  },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#eac2bd' },
  input: {
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    fontSize: 16,
    textAlign: 'right',
  },
  notice: { backgroundColor: '#fbf3e4', padding: 14, borderRadius: 14, marginVertical: 8 },
  src: {
    fontSize: 11,
    color: C.muted,
    backgroundColor: C.soft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
});
