import { useState } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { fitWithCloset, asGarment } from '@poosha/core/wish';
import { useStore } from '../src/store';
import { Picker, openStudio } from '../src/studio';
import { Text } from '../src/type';
import { useFrame, Circle } from '../src/frame';
import { C, st, Pill, Pic, IconBtn } from '../src/ui';
import { FlatLay } from '../src/shell';
export default function StyleWish() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { s, byId } = useStore(),
    { top, t, dir } = useFrame(),
    [pick, set] = useState(false);
  const w = s.wishlist?.find((x) => x.id === id);
  if (!w)
    return (
      <View style={{ paddingTop: top }}>
        <Circle icon="left" label="Back" />
      </View>
    );
  const g = asGarment(w),
    fit = fitWithCloset(s.wardrobe, w),
    by = (k: string) => (k === g.id ? g : byId(k));
  return (
    <View style={{ flex: 1, paddingTop: top, direction: dir }}>
      <View style={[st.row, { height: 56, paddingHorizontal: 16 }]}>
        <Circle icon="left" label="Back" />
        <Text style={{ flex: 1, textAlign: 'center' }}>{s.profile.city}</Text>
        <Pic w={40} h={40} radius={20} g={g} />
        <Circle icon="plus" label="Add" onPress={() => set(true)} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 64 }}>
        {(fit.looks.length ? fit.looks.map((x) => x.ids) : [[g.id]]).map((ids) => (
          <View key={ids.join()}>
            <Text style={{ padding: 16, fontSize: 16, fontWeight: '500' }}>{t('Casual', 'روزمره')}</Text>
            <Pressable
              onPress={() => openStudio(ids)}
              style={{ backgroundColor: C.panel, paddingHorizontal: '18%', paddingVertical: 16 }}
            >
              <FlatLay ids={ids} byId={by} height={302} />
              <Text style={{ color: '#888', fontSize: 12, textAlign: 'center', marginVertical: 22 }}>
                {ids.length} {t('items suggested', 'تکه پیشنهادی')}
              </Text>
            </Pressable>
            <View style={[st.row, { padding: 12 }]}>
              <IconBtn n="pencil" label="Edit" onPress={() => openStudio(ids)} />
              <View style={{ flex: 1 }} />
              <Pill
                title={t('Create Avatar', 'پرو روی من')}
                onPress={() => router.push({ pathname: '/avatar', params: { ids: ids.join(',') } })}
              />
            </View>
          </View>
        ))}
      </ScrollView>
      {pick && (
        <Picker
          selected={[g.id]}
          onClose={() => set(false)}
          onDone={(ids) => {
            set(false);
            openStudio(ids);
          }}
        />
      )}
    </View>
  );
}
