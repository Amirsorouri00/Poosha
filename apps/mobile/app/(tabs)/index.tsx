import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OCCASIONS, fa, faDate, markWorn, saveLook, stats, styleRules, today, type Occasion } from '@poosha/core';
import { useStore } from '../../src/store';
import { Btn, Chip, LookCard, Screen, st } from '../../src/ui';

export default function Today() {
  const { s, up, byId } = useStore();
  const [occ, setOcc] = useState<Occasion>('daily');
  const [v, setV] = useState(0);
  const res = useMemo(() => styleRules(s.wardrobe, { occasion: occ, locked: [], excluded: [] }), [s.wardrobe, occ]);
  const sts = stats(s);
  const look = res.ok ? res.looks[v % res.looks.length] : null;
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <Text style={st.muted}>{faDate(today())}</Text>
        <Text style={st.h1}>{s.profile.name ? `سلام ${s.profile.name}` : 'سلام'} 👋</Text>
        <Text style={st.muted}>امروز چه می‌پوشی؟</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 12 }}>
          {(Object.keys(OCCASIONS) as Occasion[]).map((o) => <Chip key={o} label={`${OCCASIONS[o].emoji} ${OCCASIONS[o].label}`} on={o === occ} onPress={() => { setOcc(o); setV(0); }} />)}
        </ScrollView>
        {look ? (
          <LookCard look={look} byId={byId}>
            <Btn title="پوشیدمش" onPress={() => up((x) => markWorn(x, look.ids))} />
            <Btn title="پیشنهاد دیگر" kind="ghost" onPress={() => setV(v + 1)} />
            <Btn title="ذخیره" kind="ghost" onPress={() => up((x) => saveLook(x, look))} />
          </LookCard>
        ) : <View style={st.notice}><Text>{!res.ok && res.reason}</Text></View>}
        <View style={[st.card, st.row, { justifyContent: 'space-around' }]}>
          {([[sts.total, 'لباس'], [s.saved.length, 'استایل'], [sts.worn, 'روز ثبت‌شده'], [sts.never.length, 'نپوشیده']] as [number, string][]).map(([n, l]) => (
            <View key={l} style={{ alignItems: 'center' }}><Text style={{ fontSize: 22, fontWeight: '700' }}>{fa(n)}</Text><Text style={st.muted}>{l}</Text></View>))}
        </View>
      </Screen>
    </SafeAreaView>
  );
}
