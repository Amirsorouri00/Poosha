// v3 shell for the phone: date + wordmark + avatar header, product flat-lay, and the floating black dock.
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { faDate, today, type Garment } from '@poosha/core';
import { tabs } from '@poosha/ui';
import { useStore } from './store';
import { C, Icon, Orb, Pic, tap } from './ui';

export function Header() {
  const { s } = useStore();
  const insets = useSafeAreaInsets();
  const d = today();
  return (
    <View style={{ backgroundColor: '#fff', paddingTop: insets.top + 10, paddingBottom: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable accessibilityLabel="تقویم" onPress={() => { tap(); router.push('/plan'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 92 }}>
        <Icon n="cal" s={25} w={1.5} />
        <Text style={{ fontSize: 26, fontWeight: '500' }}>{faDate(d, { day: 'numeric' })}</Text>
        <View><Text style={{ fontSize: 11, color: C.muted, textAlign: 'left' }}>امروز</Text><Text style={{ fontSize: 11, color: C.muted, textAlign: 'left' }}>{faDate(d, { month: 'long' })}</Text></View>
      </Pressable>
      <View style={{ alignItems: 'center' }} accessibilityLabel="پوشا">
        <Text style={{ fontSize: 32, fontWeight: '900', letterSpacing: -1, lineHeight: 36 }}>پوشا</Text>
        <Text style={{ fontSize: 9.5, letterSpacing: 4, color: '#333', marginTop: -2 }}>POOSHA</Text>
      </View>
      <Pressable accessibilityLabel="نمایه" onPress={() => { tap(); router.push('/me'); }} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#e9e9e7', alignItems: 'center', justifyContent: 'center', marginStart: 40 }}>
        <Text style={{ fontSize: 19, fontWeight: '500' }}>{(s.profile.name || 'پ')[0]}</Text>
      </Pressable>
    </View>
  );
}

const ROUTE: Record<string, string> = { today: 'index', discover: 'discover', stylist: 'stylist', closet: 'closet', lookbook: 'lookbook' };

/** Floating black dock with the stylist orb in the middle; replaces the default tab bar. */
type DockProps = { state: { index: number; routes: { name: string; key: string }[] }; navigateToTab: (routeKey: string) => void };
export function Dock({ state, navigateToTab }: DockProps) {
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  return (
    <View style={{ position: 'absolute', left: 10, right: 10, bottom: Math.max(insets.bottom, 10) + 2, height: 80, borderRadius: 40, backgroundColor: C.dock, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 12 }}>
      {tabs.map((t) => {
        const on = current === ROUTE[t.key];
        return (
          <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label} onPress={() => { tap(); const r = state.routes.find((x) => x.name === ROUTE[t.key]); if (r) navigateToTab(r.key); }} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            {t.icon === 'orb' ? <View style={{ marginTop: -6 }}><Orb on={on} /></View> : <Icon n={t.icon} s={24} c={on ? '#fff' : C.dockMuted} w={on ? 2 : 1.5} />}
            <Text style={{ fontSize: 11, color: on ? '#fff' : C.dockMuted, fontWeight: on ? '700' : '400' }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const BIG = new Set(['top', 'dress', 'bottom']);
/** Product flat-lay: tops, dresses and bottoms large on one side; layers, shoes, bags and accessories on the other. */
export function FlatLay({ ids, byId, height = 520 }: { ids: string[]; byId: (id: string) => Garment | undefined; height?: number }) {
  const gs = ids.map(byId).filter(Boolean) as Garment[];
  const cols = [gs.filter((g) => BIG.has(g.category)), gs.filter((g) => !BIG.has(g.category))].filter((c) => c.length);
  return (
    <View style={{ flexDirection: 'row', gap: 8, height }}>
      {cols.map((col, i) => (
        <View key={i} style={{ flex: i === 0 && BIG.has(col[0].category) ? 1.15 : 1, justifyContent: 'center', gap: 6 }}>
          {col.map((g) => <Pic key={g.id} g={g} w="100%" h={Math.min(i === 0 ? 270 : 180, (height - 6 * col.length) / col.length)} bg="transparent" />)}
        </View>
      ))}
    </View>
  );
}
