import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { parseRequest, planLook, saveLook, today, type StyleResult } from '@poosha/core';
import { client, useStore } from '../../src/store';
import { Btn, LookCard, Screen, st } from '../../src/ui';

export default function Stylist() {
  const { s, up, byId, user } = useStore();
  const [text, setText] = useState('');
  const [res, setRes] = useState<StyleResult | null>(null);
  const [busy, setBusy] = useState(false);
  const { lock } = useLocalSearchParams<{ lock?: string }>();
  const [locks, setLocks] = useState<string[]>([]);
  useEffect(() => { if (lock) setLocks([lock]); }, [lock]);
  const run = async () => {
    setBusy(true);
    try { setRes(await client.ai.style(s.wardrobe, parseRequest(text, s.wardrobe, { locked: locks }), 3, { taste: s.profile.taste })); } finally { setBusy(false); }
  };
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <Text style={st.h1}>استایلیست</Text>
        <Text style={st.muted}>{user ? 'اگر مدل رایگان روی سرور فعال باشد از آن استفاده می‌شود؛ وگرنه قواعد محلی.' : 'حالت قواعد محلی. برای هوش مصنوعی وارد حساب شو.'}</Text>
        <View style={[st.card, st.row, { marginTop: 12, padding: 6 }]}>
          <TextInput style={{ flex: 1, padding: 10, textAlign: 'right' }} value={text} onChangeText={setText} placeholder="امروز کجا می‌روی؟" onSubmitEditing={run} />
          <Btn title={busy ? '…' : 'بفرست'} onPress={run} disabled={busy} />
        </View>
        {locks.length > 0 && <View style={[st.row, { marginTop: 8 }]}>{locks.map((id) => <Text key={id} onPress={() => setLocks(locks.filter((x) => x !== id))} style={st.src}>🔒 {byId(id)?.name} ×</Text>)}</View>}
        {res && !res.ok && <View style={st.notice}><Text>{res.reason}</Text></View>}
        {res?.ok && res.looks.map((l) => <LookCard key={l.id} look={l} byId={byId}>
          <Btn title="ذخیره" onPress={() => up((x) => saveLook(x, l))} />
          <Btn title="برای امروز" kind="ghost" onPress={() => up((x) => planLook(x, today(), l.ids, l.title))} />
        </LookCard>)}
      </Screen>
    </SafeAreaView>
  );
}
