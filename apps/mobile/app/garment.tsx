import { confirmRemoval } from '../src/studio';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  INVENTORY,
  inventoryKind,
  inventoryKinds,
  inventoryFields,
  COLORS,
  SEASONS,
  type Season,
  OCCASIONS,
  colorLabel,
  removeGarment,
  upsertGarment,
  type Garment,
  type Occasion,
} from '@poosha/core';
import { photoData } from '../src/intake';
import { parsePrice } from '@poosha/core/wish';
import { useStore } from '../src/store';
import { Btn, C, Chip, Pic, st } from '../src/ui';

export default function GarmentEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { s, up } = useStore();
  const g = s.wardrobe.find((x) => x.id === id);
  const [d, setD] = useState<Partial<Garment>>({
    category: 'top',
    color: 'black',
    occasions: ['daily'],
    season: 'all',
    name: '',
    ...g,
  });
  const set = (p: Partial<Garment>) => setD((x) => ({ ...x, ...p }));
  const pick = async (camera: boolean) => {
    const opts: ImagePicker.ImagePickerOptions = {
      quality: 0.7,
      allowsEditing: true,
      aspect: [3, 4],
      mediaTypes: ['images'],
    };
    const perm = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('دسترسی لازم است', 'از تنظیمات گوشی اجازه بده.');
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = r.assets?.[0];
    if (a) set({ image: await photoData(a.uri, 640), sample: false });
  };
  const save = () => {
    if (!d.name?.trim()) return Alert.alert('نام لباس را بنویس');
    up((x) => upsertGarment(x, { ...d, name: d.name!.trim() } as Garment));
    router.back();
  };
  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={st.row}>
        <Text style={[st.h1, { flex: 1 }]}>{g ? 'ویرایش لباس' : 'لباس تازه'}</Text>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={{ fontSize: 22 }}>✕</Text>
        </Pressable>
      </View>
      <View style={{ alignItems: 'center', marginVertical: 12 }}>
        <Pic g={d as Garment} w={150} />
      </View>
      <View style={[st.row, { justifyContent: 'center' }]}>
        <Btn title="📷 دوربین" kind="ghost" onPress={() => pick(true)} />
        <Btn title="🖼 گالری" kind="ghost" onPress={() => pick(false)} />
      </View>
      <Text style={st.label}>نام</Text>
      <TextInput style={st.input} value={d.name} onChangeText={(name) => set({ name })} placeholder="مثلاً کت سرمه‌ای" />
      <Text style={st.label}>برند و قیمت</Text>
      <TextInput
        style={st.input}
        value={d.brand ?? ''}
        onChangeText={(brand) => set({ brand })}
        placeholder="برند (اختیاری)"
      />
      <TextInput
        style={st.input}
        value={d.price?.toString() ?? ''}
        onChangeText={(v) => set({ price: parsePrice(v) })}
        keyboardType="number-pad"
        placeholder="قیمت به تومان"
      />
      <Text style={st.label}>دسته</Text>
      <View style={st.wrap}>
        {inventoryKinds.map((c) => (
          <Chip
            key={c}
            label={INVENTORY[c]}
            on={inventoryKind({ category: d.category!, detail: d.detail }) === c}
            onPress={() => set(inventoryFields(c))}
          />
        ))}
      </View>
      <Text style={st.label}>رنگ · {colorLabel(d.color!)}</Text>
      <View style={st.wrap}>
        {Object.entries(COLORS).map(([k, c]) => (
          <Pressable
            key={k}
            accessibilityLabel={c.label}
            onPress={() => set({ color: k })}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: c.hex,
              margin: 3,
              borderWidth: d.color === k ? 3 : 1,
              borderColor: d.color === k ? C.accent : C.line,
            }}
          />
        ))}
      </View>
      <Text style={st.label}>فصل</Text>
      <View style={st.wrap}>
        {Object.entries(SEASONS).map(([k, label]) => (
          <Chip key={k} label={label} on={d.season === k} onPress={() => set({ season: k as Season })} />
        ))}
      </View>
      <Text style={st.label}>یادداشت</Text>
      <TextInput
        style={st.input}
        value={d.notes ?? ''}
        placeholder="اندازه، جنس یا روش نگهداری"
        onChangeText={(notes) => set({ notes })}
      />
      <Text style={st.label}>مناسبت‌ها</Text>
      <View style={st.wrap}>
        {(Object.keys(OCCASIONS) as Occasion[]).map((o) => {
          const on = d.occasions?.includes(o);
          return (
            <Chip
              key={o}
              label={OCCASIONS[o].label}
              on={on}
              onPress={() => set({ occasions: on ? d.occasions!.filter((x) => x !== o) : [...(d.occasions ?? []), o] })}
            />
          );
        })}
      </View>
      <View style={{ height: 20 }} />
      <Btn title="ذخیره" disabled={!d.name?.trim()} onPress={save} />
      {g && (
        <View style={{ marginTop: 10 }}>
          <Btn
            title="حذف از کمد"
            kind="danger"
            onPress={() =>
              confirmRemoval('لباس از کمد و استایل‌ها حذف شود؟', () => {
                up((x) => removeGarment(x, g.id));
                router.dismissTo('/closet');
              })
            }
          />
        </View>
      )}
    </ScrollView>
  );
}
