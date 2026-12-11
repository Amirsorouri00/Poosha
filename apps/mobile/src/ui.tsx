import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Svg, { Path } from 'react-native-svg';
import { colorHex, type Garment, type Look } from '@poosha/core';
import { color as C, icons, radius, silhouettes } from '@poosha/ui';

export { C };
export const tap = () => Haptics.selectionAsync().catch(() => {});

export const Icon = ({ n, s = 22, c = C.ink, w = 1.6 }: { n: string; s?: number; c?: string; w?: number }) => (
  <Svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"><Path d={icons[n]} /></Svg>
);

/** Garment on a light-grey panel (v2): cut-out photo contained, or a silhouette in its colour. */
export function Pic({ g, w = 80, h, bg = C.panel, radius: r = 0 }: { g?: Partial<Garment>; w?: number | `${number}%`; h?: number; bg?: string; radius?: number }) {
  const W = typeof w === 'number' ? w : undefined;
  const H = h ?? (W ? (W * 6) / 5 : 140);
  const box = { width: w, height: H, backgroundColor: bg, borderRadius: r, alignItems: 'center' as const, justifyContent: 'center' as const, overflow: 'hidden' as const };
  if (!g) return <View style={box} />;
  if (g.image) return <View style={box}><Image source={{ uri: g.image }} style={{ width: '88%', height: '88%' }} contentFit="contain" transition={150} /></View>;
  const hex = colorHex(g.color ?? 'grey');
  const light = ['#f7f6f2', '#eee4d0', '#d8c3a5', '#e8a0b4', '#e5b83b'].includes(hex);
  return <View style={box}><Svg width="58%" height="58%" viewBox="0 0 24 24"><Path d={silhouettes[g.category ?? 'top']} fill={hex} stroke={light ? '#00000033' : 'none'} strokeWidth={0.5} /></Svg></View>;
}
export const Pill = ({ title, onPress, kind = 'black', icon, disabled, small, style }: { title: string; onPress: () => void; kind?: 'black' | 'white' | 'outline' | 'ghostdark'; icon?: string; disabled?: boolean; small?: boolean; style?: object }) => {
  const fg = kind === 'black' || kind === 'ghostdark' ? '#fff' : C.ink;
  return (
    <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} style={({ pressed }) => [st.pill, small && { height: 36, paddingHorizontal: 14 },
      kind === 'white' && { backgroundColor: '#fff' }, kind === 'outline' && { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line }, kind === 'ghostdark' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#ffffff66' },
      (pressed || disabled) && { opacity: disabled ? 0.45 : 0.8 }, style]}>
      {icon ? <Icon n={icon} s={small ? 16 : 18} c={fg} /> : null}<Text style={{ color: fg, fontWeight: '600', fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
};
export const IconBtn = ({ n, onPress, label, on, bg, c, size = 40 }: { n: string; onPress: () => void; label: string; on?: boolean; bg?: string; c?: string; size?: number }) => (
  <Pressable accessibilityLabel={label} hitSlop={4} onPress={() => { tap(); onPress(); }} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg ?? (on ? C.soft : 'transparent') }}>
    <Icon n={n} s={20} c={c ?? C.ink} />
  </Pressable>
);
export const Btn = ({ title, onPress, kind = 'primary', disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean }) => (
  <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} style={({ pressed }) => [st.btn, kind === 'ghost' && { backgroundColor: C.soft }, kind === 'danger' && st.danger, (pressed || disabled) && { opacity: 0.6 }]}>
    <Text style={{ color: kind === 'primary' ? '#fff' : kind === 'danger' ? C.danger : C.ink, fontWeight: '600' }}>{title}</Text>
  </Pressable>
);
export const Chip = ({ label, on, onPress, count }: { label: string; on?: boolean; onPress: () => void; count?: string }) => (
  <Pressable onPress={() => { tap(); onPress(); }} style={[st.chip, on && { backgroundColor: C.accent }]}>
    <Text style={{ color: on ? '#fff' : C.ink, fontSize: 13.5 }}>{label}{count ? <Text style={{ color: on ? '#ffffffb3' : C.muted, fontSize: 11 }}> {count}</Text> : null}</Text>
  </Pressable>
);
export function LookCard({ look, byId, children }: { look: Look; byId: (id: string) => Garment | undefined; children?: React.ReactNode }) {
  return (
    <View style={st.card}>
      <View style={st.row}><Text style={[st.h3, { flex: 1 }]}>{look.title}</Text><Text style={[st.src, look.source === 'ai' && { backgroundColor: C.aiBg, color: C.aiInk }]}>{look.source === 'ai' ? 'هوش مصنوعی' : look.source === 'rules' ? 'قواعد محلی' : 'دستی'}</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
        {look.ids.map((id) => { const g = byId(id); return g ? <View key={id} style={{ marginEnd: 8, width: 78 }}><Pic g={g} w={78} radius={8} /><Text numberOfLines={1} style={st.cap}>{g.name}</Text></View> : null; })}
      </ScrollView>
      {look.reason ? <Text style={st.muted}>{look.reason}</Text> : null}
      {children ? <View style={[st.row, { marginTop: 10, flexWrap: 'wrap' }]}>{children}</View> : null}
    </View>
  );
}
export const Screen = ({ children }: { children: React.ReactNode }) => (
  <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 18, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
);

export const st = StyleSheet.create({
  h1: { fontSize: 26, fontWeight: '700', color: C.ink, textAlign: 'left' },
  h3: { fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'left' },
  muted: { color: C.muted, textAlign: 'left' },
  cap: { fontSize: 12, color: C.muted, marginTop: 4, textAlign: 'center' },
  label: { color: C.muted, marginTop: 16, marginBottom: 6, textAlign: 'left' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  card: { backgroundColor: C.card, borderRadius: radius.lg, padding: 16, marginVertical: 8, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  chip: { paddingVertical: 7, paddingHorizontal: 13, borderRadius: 999, backgroundColor: C.soft, marginEnd: 6 },
  pill: { height: 48, paddingHorizontal: 22, borderRadius: 999, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: C.accent, alignItems: 'center' },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#eac2bd' },
  input: { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 14, fontSize: 16, textAlign: 'right' },
  notice: { backgroundColor: '#fbf3e4', padding: 14, borderRadius: 14, marginVertical: 8 },
  src: { fontSize: 11, color: C.muted, backgroundColor: C.soft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
});
