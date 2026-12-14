import { Alert, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { LookCard } from '../src/ui';
import { clearSamples, fa, faDate, unsaveLook } from '@poosha/core';
import { client, useStore } from '../src/store';
import { Btn, Screen, st } from '../src/ui';
import { ReminderSettings } from '../src/reminders';

export default function Me() {
  const { s, up, byId, user, sync, status, lastSync } = useStore();
  const who = user?.email ?? user?.phone;
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <View style={[st.row, { justifyContent: 'space-between' }]}><Text style={st.h1}>نمایه</Text><Text onPress={() => router.back()} style={{ fontSize: 22 }}>✕</Text></View>
        <Btn title="آواتار برای پرو" onPress={() => router.push('/avatar')} />
        <ReminderSettings />
        <View style={st.card}>
          {user ? (
            <>
              <Text style={st.h3}>{who}</Text>
              <Text style={st.muted}>
                {status === 'syncing' ? 'در حال همگام‌سازی…' : status === 'offline' ? 'آفلاین — بعداً همگام می‌شود' : status === 'error' ? 'همگام‌سازی ناموفق بود' : lastSync ? `همگام شد · ${new Date(lastSync).toLocaleTimeString('fa-IR')}` : 'همگام'}
              </Text>
              <View style={[st.row, { marginTop: 10 }]}>
                <Btn title="همگام‌سازی" kind="ghost" onPress={sync} />
                <Btn title="خروج" kind="danger" onPress={() => client.auth.logout()} />
              </View>
            </>
          ) : (
            <>
              <Text style={st.h3}>کمدت را روی همه‌ی دستگاه‌ها داشته باش</Text>
              <Text style={[st.muted, { marginVertical: 6 }]}>با ایمیل یا شماره موبایل وارد شو. بدون حساب هم همه‌چیز روی همین گوشی کار می‌کند.</Text>
              <Btn title="ورود / ثبت‌نام" onPress={() => router.push('/sign-in')} />
            </>
          )}
        </View>
        <Text style={st.label}>نام</Text>
        <TextInput style={st.input} value={s.profile.name} onChangeText={(name) => up((x) => ({ ...x, profile: { ...x.profile, name } }))} placeholder="نامت" />
        <Text style={[st.h3, { marginTop: 22 }]}>استایل‌های ذخیره‌شده · {fa(s.saved.length)}</Text>
        {s.saved.map((l) => <LookCard key={l.id} look={l} byId={byId}><Btn title="حذف" kind="danger" onPress={() => up((x) => unsaveLook(x, l.id))} /></LookCard>)}
        <Text style={[st.h3, { marginTop: 22 }]}>برنامه</Text>
        {s.plan.slice(-7).map((p) => <Text key={p.id} style={st.muted}>{faDate(p.date)} — {p.title}{p.worn ? ' ✓' : ''}</Text>)}
        <View style={{ marginTop: 24, gap: 10 }}>
          {s.wardrobe.some((g) => g.sample) && <Btn title="حذف لباس‌های نمونه" kind="ghost" onPress={() => up(clearSamples)} />}
          {user && <Btn title="حذف حساب و همه‌ی داده‌های سرور" kind="danger" onPress={() => Alert.alert('حذف حساب؟', 'همه‌ی داده‌های سرور پاک می‌شود و برگشت‌پذیر نیست.', [{ text: 'انصراف' }, { text: 'حذف', style: 'destructive', onPress: () => client.auth.deleteAccount().catch((e) => Alert.alert(String(e.message))) }])} />}
        </View>
      </Screen>
    </SafeAreaView>
  );
}
