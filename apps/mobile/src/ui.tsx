import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { CATEGORIES, colorHex, type Garment, type Look } from '@poosha/core';
import { color as C, radius } from '@poosha/ui';

export { C };
export const tap = () => Haptics.selectionAsync().catch(() => {});

export function Pic({ g, w = 80 }: { g?: Garment; w?: number }) {
  const h = (w * 4) / 3;
  if (!g) return <View style={{ width: w, height: h }} />;
  if (g.image) return <Image source={{ uri: g.image }} style={{ width: w, height: h, borderRadius: 12 }} contentFit="cover" transition={150} />;
  return (
    <View style={{ width: w, height: h, borderRadius: 12, backgroundColor: colorHex(g.color) + '44', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: w * 0.42, height: w * 0.42, borderRadius: w, backgroundColor: colorHex(g.color), borderWidth: 1, borderColor: '#0002' }} />
      <Text style={{ fontSize: 10, color: C.muted, marginTop: 6 }}>{CATEGORIES[g.category]}</Text>
    </View>
  );
}
export const Btn = ({ title, onPress, kind = 'primary', disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean }) => (
  <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} style={({ pressed }) => [st.btn, kind === 'ghost' && { backgroundColor: C.soft }, kind === 'danger' && st.danger, (pressed || disabled) && { opacity: 0.6 }]}>
    <Text style={{ color: kind === 'primary' ? '#fff' : kind === 'danger' ? C.danger : C.ink, fontWeight: '600' }}>{title}</Text>
  </Pressable>
);
export const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable onPress={() => { tap(); onPress(); }} style={[st.chip, on && { backgroundColor: C.accent, borderColor: C.accent }]}><Text style={{ color: on ? '#fff' : C.ink }}>{label}</Text></Pressable>
);
export function LookCard({ look, byId, children }: { look: Look; byId: (id: string) => Garment | undefined; children?: React.ReactNode }) {
  return (
    <View style={st.card}>
      <View style={st.row}><Text style={[st.h3, { flex: 1 }]}>{look.title}</Text><Text style={[st.src, look.source === 'ai' && { backgroundColor: C.aiBg, color: C.aiInk }]}>{look.source === 'ai' ? 'هوش مصنوعی' : look.source === 'rules' ? 'قواعد محلی' : 'دستی'}</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>
        {look.ids.map((id) => { const g = byId(id); return g ? <View key={id} style={{ marginEnd: 8, width: 78 }}><Pic g={g} w={78} /><Text numberOfLines={1} style={st.cap}>{g.name}</Text></View> : null; })}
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
  chip: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginEnd: 8 },
  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: C.accent, alignItems: 'center' },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#eac2bd' },
  input: { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 14, fontSize: 16, textAlign: 'right' },
  notice: { backgroundColor: '#fbf3e4', padding: 14, borderRadius: 14, marginVertical: 8 },
  src: { fontSize: 11, color: C.muted, backgroundColor: C.soft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
});
