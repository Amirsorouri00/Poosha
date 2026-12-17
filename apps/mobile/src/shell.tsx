import { Pressable, View, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { faDate, today, type Garment } from '@poosha/core';
import { useStore } from './store';
import { C, Icon, IconBtn, Pic, tap, st } from './ui';
import { Text } from './type';

export function Header() {
  const { s } = useStore(),
    insets = useSafeAreaInsets();
  return (
    <View
      style={[st.row, { paddingTop: insets.top + 10, paddingHorizontal: 18, paddingBottom: 10, backgroundColor: C.bg }]}
    >
      <Pressable
        onPress={() => router.push('/me')}
        accessibilityLabel="نمایه"
        style={{
          width: 42,
          height: 42,
          borderRadius: 24,
          backgroundColor: C.soft,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        {s.portrait ? (
          <Image source={{ uri: s.portrait }} style={{ width: 42, height: 42, borderRadius: 22 }} />
        ) : (
          <Icon n="me" />
        )}
      </Pressable>
      <IconBtn n="bell" label="اعلان‌ها" onPress={() => router.push('/activity')} />
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={{ fontWeight: '900', fontSize: 29, lineHeight: 40, color: C.accent }}>پوشا</Text>
      </View>
      <Pressable
        accessibilityLabel="تقویم"
        onPress={() => router.push('/plan')}
        style={[st.row, { width: 90, justifyContent: 'flex-end' }]}
      >
        <View>
          <Text style={{ fontSize: 11, color: C.muted }}>{faDate(today(), { weekday: 'long' })}</Text>
          <Text style={{ fontSize: 13, fontWeight: '700' }}>{faDate(today(), { day: 'numeric', month: 'short' })}</Text>
        </View>
        <Icon n="cal" s={21} />
      </Pressable>
    </View>
  );
}

const nav = [
  ['index', 'امروز', 'home'],
  ['closet', 'کمد', 'closet'],
  ['add', 'افزودن', 'plus'],
  ['discover', 'کشف', 'discover'],
  ['lookbook', 'دفتر من', 'bookmark'],
];
type DockProps = {
  state: { index: number; routes: { name: string; key: string }[] };
  navigateToTab: (routeKey: string) => void;
};
export function Dock({ state, navigateToTab }: DockProps) {
  const { bottom } = useSafeAreaInsets(),
    current = state.routes[state.index]?.name;
  if (current === 'stylist') return null;
  return (
    <View
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        paddingBottom: Math.max(bottom, 10),
        paddingTop: 9,
        flexDirection: 'row',
        backgroundColor: '#fff',
        borderTopColor: C.line,
        borderTopWidth: 1,
      }}
    >
      {nav.map(([key, label, icon]) => {
        const active = current === key,
          add = key === 'add',
          color = active ? C.accent : C.muted;
        return (
          <Pressable
            key={key}
            accessibilityRole={add ? 'button' : 'tab'}
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            onPress={() => {
              tap();
              if (add) return router.push('/add');
              const r = state.routes.find((x) => x.name === key);
              if (r) navigateToTab(r.key);
            }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}
          >
            {add ? (
              <View
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 19,
                  backgroundColor: C.accent,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Icon n="plus" c="#fff" s={28} />
              </View>
            ) : (
              <>
                <Icon n={icon} c={color} w={active ? 2.1 : 1.55} s={23} />
                <Text style={{ color, fontSize: 12, fontWeight: active ? '700' : '400' }}>{label}</Text>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const BIG = new Set(['top', 'dress', 'bottom']);
export function FlatLay({
  ids,
  byId,
  height = 320,
}: {
  ids: string[];
  byId: (id: string) => Garment | undefined;
  height?: number;
}) {
  const gs = ids.map(byId).filter(Boolean) as Garment[];
  const cols = [gs.filter((g) => BIG.has(g.category)), gs.filter((g) => !BIG.has(g.category))].filter((c) => c.length);
  if (!gs.length)
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={st.muted}>لباسی انتخاب نشده</Text>
      </View>
    );
  return (
    <View style={{ flexDirection: 'row', gap: 6, height }}>
      {cols.map((col, i) => (
        <View key={i} style={{ flex: i === 0 ? 1.12 : 1, justifyContent: 'center', gap: 5 }}>
          {col.map((g) => (
            <Pic key={g.id} g={g} w="100%" h={Math.max(16, (height - 5 * col.length) / col.length)} bg="transparent" />
          ))}
        </View>
      ))}
    </View>
  );
}
