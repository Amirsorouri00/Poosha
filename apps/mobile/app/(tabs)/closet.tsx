import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { CATEGORIES, fa, type Category } from '@poosha/core';
import { useStore } from '../../src/store';
import { C, Chip, Pic, Screen, st, tap } from '../../src/ui';

export default function Closet() {
  const { s } = useStore();
  const [cat, setCat] = useState<Category | 'all'>('all');
  const list = s.wardrobe.filter((g) => cat === 'all' || g.category === cat);
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <Text style={st.h1}>کمد</Text><Text style={st.muted}>{fa(s.wardrobe.length)} لباس</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 12 }}>
          <Chip label="همه" on={cat === 'all'} onPress={() => setCat('all')} />
          {(Object.keys(CATEGORIES) as Category[]).map((c) => <Chip key={c} label={CATEGORIES[c]} on={cat === c} onPress={() => setCat(c)} />)}
        </ScrollView>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {list.map((g) => (
            <Pressable key={g.id} onPress={() => router.push({ pathname: '/garment', params: { id: g.id } })} style={{ width: '31%' }}>
              <Pic g={g} w={104} /><Text numberOfLines={1} style={st.cap}>{g.name}{g.sample ? ' · نمونه' : ''}</Text>
            </Pressable>))}
        </View>
        {!list.length && <Text style={[st.muted, { textAlign: 'center', marginTop: 40 }]}>کمدت خالی است. با + اولین لباس را اضافه کن.</Text>}
      </Screen>
      <Pressable onPress={() => { tap(); router.push('/garment'); }} style={{ position: 'absolute', bottom: 24, left: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', elevation: 6 }}>
        <Text style={{ color: '#fff', fontSize: 28 }}>+</Text>
      </Pressable>
    </SafeAreaView>
  );
}
