import { fittingLayer } from './intake';
import { useState, useEffect } from 'react';
import { View, Image, Pressable, ScrollView } from 'react-native';
import type { Garment, Category } from '@poosha/core';
import { Text } from './type';
import { C, Chip, st } from './ui';

// Position is in canvas fractions, so the layout is independent of screen size.
type Position = { y: number; x: number; size: number; hidden?: boolean };
const initial: Record<Category, [number, number]> = {
  top: [0.32, 0.42],
  layer: [0.34, 0.5],
  bottom: [0.655, 0.51],
  dress: [0.45, 0.68],
  bag: [0.51, 0.22],
  accessory: [0.2, 0.15],
  shoes: [0.91, 0.18],
};

export function Fitting({ photo, items }: { photo: string; items: Garment[] }) {
  const [layers, setLayers] = useState<Record<string, string>>({});
  const [originals, setOriginals] = useState(false);
  useEffect(() => {
    let stop = false;
    (async () => {
      for (const g of items) {
        if (stop) return;
        if (!g.image) continue;
        const layer = await fittingLayer(g.image).catch(() => g.image);
        if (!stop && layer && layer !== g.image) setLayers((prev) => ({ ...prev, [g.id]: layer }));
      }
    })();
    return () => {
      stop = true;
    };
  }, [items]);
  const [active, setActive] = useState(items[0].id),
    [positions, setPositions] = useState<Record<string, Position>>({});
  const pos = (g: Garment) =>
    positions[g.id] ?? { y: initial[g.category][0], x: g.category === 'bag' ? 0.26 : 0.5, size: initial[g.category][1] };
  const selected = items.find((g) => g.id === active) ?? items[0],
    at = pos(selected);
  const move = (patch: Partial<Position>) => setPositions({ ...positions, [selected.id]: { ...at, ...patch } });
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.muted}>پرو دستی · روی عکس بزن تا جای لایه عوض شود. این چیدمان اندازه واقعی را نشان نمی‌دهد.</Text>
      <View
        style={{
          alignSelf: 'center',
          height: 388,
          width: 276,
          borderRadius: 18,
          overflow: 'hidden',
          direction: 'ltr',
          backgroundColor: C.soft,
        }}
      >
        <Image source={{ uri: photo }} style={{ width: 276, height: 388 }} resizeMode="contain" />
        {items.map((g) => {
          const p = pos(g),
            size = p.size * 388;
          return !p.hidden ? (
            <Image
              key={g.id}
              source={{ uri: (!originals && layers[g.id]) || g.image }}
              resizeMode="contain"
              style={{
                position: 'absolute',
                start: p.x * 276 - size / 2,
                top: p.y * 388 - size / 2,
                width: size,
                height: size,
              }}
            />
          ) : null;
        })}
        <Pressable
          accessibilityLabel="جای لباس روی عکس"
          onPress={(e) => move({ x: e.nativeEvent.locationX / 276, y: e.nativeEvent.locationY / 388 })}
          style={{ position: 'absolute', width: '100%', height: '100%' }}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {items.map((g) => (
          <Chip key={g.id} on={selected.id === g.id} label={g.name} onPress={() => setActive(g.id)} />
        ))}
      </ScrollView>
      <View style={st.wrap}>
        <Chip label="کوچک‌تر" onPress={() => move({ size: Math.max(0.06, at.size - 0.04) })} />
        <Chip label="بزرگ‌تر" onPress={() => move({ size: Math.min(1, at.size + 0.04) })} />
        <Chip label={at.hidden ? 'نمایش' : 'پنهان'} onPress={() => move({ hidden: !at.hidden })} />
        {Object.keys(layers).length > 0 && (
          <Chip label={originals ? 'برش خودکار' : 'عکس‌های اصلی'} onPress={() => setOriginals(!originals)} />
        )}
        <Chip label="از نو" onPress={() => setPositions({})} />
      </View>
    </View>
  );
}
