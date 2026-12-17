import { Pressable, View, Image, Platform } from 'react-native';
import { BlurView } from 'expo-blur';
import { router } from 'expo-router';
import { type Garment } from '@poosha/core';
import { useStore } from './store';
import { Icon, IconBtn, Pic, tap, st } from './ui';
import { useFrame, center, shadow } from './frame';
import { Text } from './type';
export function Wordmark({ small = false }: { small?: boolean }) {
  return (
    <Text
      style={{
        fontFamily: 'Wordmark',
        letterSpacing: 0.6,
        fontSize: small ? 16 : 31,
        color: small ? 'white' : 'black',
        textAlign: 'center',
      }}
    >
      POOSHA
    </Text>
  );
}
export function Header() {
  const { top, dir, t } = useFrame(),
    { s } = useStore();
  return (
    <View style={{ paddingTop: top, backgroundColor: 'white', direction: dir }}>
      <View style={[center, { height: 48 }]}>
        <Pressable onPress={() => router.push('/plan')} accessibilityLabel={t('Calendar', 'تقویم')}>
          <Wordmark />
        </Pressable>
        <View style={{ position: 'absolute', end: 10, flexDirection: 'row' }}>
          <IconBtn n="help" size={38} label={t('Help', 'راهنما')} onPress={() => router.push('/help')} />
          <View>
            <IconBtn
              n="bell"
              label={t('Notifications', 'اعلان‌ها')}
              size={38}
              onPress={() => router.push('/activity')}
            />
            {!!(s.wishlist?.length || s.saved.length || s.bookings?.length) && (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  right: 6,
                  top: 7,
                  height: 7,
                  width: 7,
                  borderRadius: 4,
                  backgroundColor: '#ff4141',
                }}
              />
            )}
          </View>
        </View>
      </View>
    </View>
  );
}
type DockProps = {
  state: { index: number; routes: { name: string; key: string }[] };
  navigateToTab: (routeKey: string) => void;
};

export function Dock({ state, navigateToTab }: DockProps) {
  const { bottom, dir, t } = useFrame(),
    { s } = useStore();
  const current = state.routes[state.index]?.name;
  if (current === 'stylist') return null;
  const nav = [
    ['index', t('Home', 'امروز'), 'home'],
    ['closet', t('Closet', 'کمد'), 'closet'],
    ['discover', t('Discover', 'کشف'), 'bag'],
    ['profile', t('Profile', 'نمایه'), 'me'],
  ];
  return (
    <View
      pointerEvents="box-none"
      style={[st.row, { position: 'absolute', left: 16, right: 16, bottom, direction: dir, gap: 12 }]}
    >
      <View
        style={[
          shadow,
          { flex: 1, borderRadius: 32, backgroundColor: Platform.OS === 'android' ? '#fffe' : '#ffffff77' },
        ]}
      >
        <View style={{ borderRadius: 32, overflow: 'hidden' }}>
          <BlurView
            intensity={38}
            tint="light"
            style={{
              flexDirection: 'row',
              height: 56,
              padding: 4,
              borderRadius: 32,
              borderWidth: 1,
              borderColor: '#ffffffaa',
            }}
          >
            {nav.map(([key, label, icon]) => {
              const active = current === key || (key === 'profile' && current === 'lookbook');
              return (
                <Pressable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    tap();
                    const r = state.routes.find((x) => x.name === key);
                    if (r) navigateToTab(r.key);
                  }}
                  style={[center, { flex: 1, borderRadius: 32, backgroundColor: active ? '#80838e38' : 'transparent' }]}
                >
                  {icon === 'me' ? (
                    <View
                      style={[
                        center,
                        { borderRadius: 14, width: 24, height: 24, backgroundColor: '#111', overflow: 'hidden' },
                      ]}
                    >
                      {s.portrait ? (
                        <Image source={{ uri: s.portrait }} style={{ width: 24, height: 24 }} />
                      ) : (
                        <Icon n="me" s={23} c="#ccc" fill="#ccc" />
                      )}
                    </View>
                  ) : (
                    <Icon n={icon} s={23} c={active ? '#32333a' : '#080808'} fill={active ? '#32333a' : 'none'} />
                  )}
                </Pressable>
              );
            })}
          </BlurView>
        </View>
      </View>
      <Pressable
        accessibilityLabel={t('Add', 'افزودن')}
        onPress={() => {
          tap();
          router.push('/add');
        }}
        style={[center, shadow, { height: 56, width: 56, borderRadius: 29, backgroundColor: '#151515' }]}
      >
        <Icon n="plus" c="white" s={26} />
      </Pressable>
    </View>
  );
}
// Give the longest garment in a two-piece column the larger portion.
function isLongPiece(col: Garment[], id: string) {
  const long = col.find((g) => g.category === 'bottom' || g.category === 'layer' || g.category === 'dress');
  return (long ?? col[0]).id === id;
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
  const { t } = useFrame();
  const gs = (ids.map(byId).filter(Boolean) as Garment[]).sort(
    (a, b) =>
      ['top', 'dress', 'bottom', 'layer', 'bag', 'shoes', 'accessory'].indexOf(a.category) -
      ['top', 'dress', 'bottom', 'layer', 'bag', 'shoes', 'accessory'].indexOf(b.category),
  );
  const cols = [gs.filter((g) => BIG.has(g.category)), gs.filter((g) => !BIG.has(g.category))].filter((c) => c.length);
  if (!gs.length)
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={st.muted}>{t('No pieces selected', 'لباسی انتخاب نشده')}</Text>
      </View>
    );
  return (
    <View style={{ direction: 'ltr', width: '100%', flexDirection: 'row', gap: 3, height }}>
      {cols.map((col, i) => (
        <View key={i} style={{ flex: i === 0 ? 1 : 1.06, justifyContent: 'center', gap: 0 }}>
          {col.map((g) => (
            <Pic
              key={g.id}
              g={g}
              w="100%"
              h={Math.max(16, height * (col.length === 2 ? (isLongPiece(col, g.id) ? 0.56 : 0.44) : 1 / col.length))}
              bg="transparent"
            />
          ))}
        </View>
      ))}
    </View>
  );
}
