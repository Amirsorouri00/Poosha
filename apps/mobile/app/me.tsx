import { useEffect, useState } from 'react';
import { Row, shareText, toggle } from '../src/studio';
import { STYLES } from '@poosha/core/shop';
import { cityCoords } from '@poosha/core/weather';
import { Chip, C, Pill, IconBtn } from '../src/ui';
import { photoData } from '../src/intake';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Image, Pressable, Platform, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { clearSamples, fa, faDate } from '@poosha/core';
import { client, guestWardrobe, useStore } from '../src/store';
import { Btn, Screen, st } from '../src/ui';
import { ReminderSettings } from '../src/reminders';
import { useStyleSuggestions } from '../src/style';

export default function Me() {
  const { s, up, byId, user, sync, status, lastSync } = useStore();
  const [edit, setEdit] = useState(false),
    [profile, setProfile] = useState(s.profile),
    [portrait, setPortrait] = useState(s.portrait);
  const suggested = useStyleSuggestions(s.wardrobe, edit);
  const [social, setSocial] = useState<{ followers: number; following: number; handle: string }>();
  useEffect(() => {
    if (user)
      client.social
        .me()
        .then((m) => client.social.profile(m.handle))
        .then(setSocial)
        .catch(() => {});
  }, [user]);
  const [guest, setGuest] = useState<Awaited<ReturnType<typeof guestWardrobe>>>(null),
    [transfer, setTransfer] = useState(false);
  useEffect(() => {
    if (user)
      guestWardrobe()
        .then(setGuest)
        .catch(() => {});
  }, [user]);
  const who = user?.email ?? user?.phone;
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Screen>
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <Text style={st.h1}>نمایه</Text>
          <Text onPress={() => router.back()} style={{ fontSize: 22 }}>
            ✕
          </Text>
        </View>
        <View style={[st.card, { gap: 14 }]}>
          <View style={st.row}>
            {s.portrait ? (
              <Image source={{ uri: s.portrait }} style={{ width: 68, height: 68, borderRadius: 34 }} />
            ) : (
              <IconBtn n="me" size={62} bg={C.aiBg} label="افزودن عکس" onPress={() => setEdit(true)} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={st.h3}>{s.profile.name || 'سبک من'}</Text>
              <Text style={st.muted}>{[s.profile.city, ...s.profile.styles].join(' · ')}</Text>
            </View>
            <IconBtn
              n="send"
              label="اشتراک نمایه"
              onPress={() =>
                shareText(
                  [s.profile.name, ...s.profile.styles, s.profile.instagram, social ? '@' + social.handle : '']
                    .filter(Boolean)
                    .join(' · '),
                )
              }
            />
          </View>
          <View style={[st.row, { justifyContent: 'space-around' }]}>
            {[
              [s.wardrobe.length, 'لباس', '/closet'],
              [s.saved.length, 'استایل', '/lookbook'],
              [s.trips?.length ?? 0, 'سفر', '/lookbook?section=trips'],
              [s.wishlist?.length ?? 0, 'آرزو', '/wishlist'],
            ].map(([n, l, path]) => (
              <Pressable key={l} onPress={() => router.navigate(path as never)}>
                <Text style={[st.h3, { textAlign: 'center' }]}>{fa(n)}</Text>
                <Text style={st.cap}>{l}</Text>
              </Pressable>
            ))}
          </View>
          {social && (
            <Text onPress={() => router.push({ pathname: '/u', params: { h: social.handle } })}>
              {fa(social.followers)} دنبال‌کننده · {fa(social.following)} دنبال‌شده
            </Text>
          )}
          {!edit ? (
            <Pill
              title={s.profile.onboarded ? 'ویرایش نمایه' : 'تکمیل نمایه و سلیقه'}
              onPress={() => {
                setProfile(s.profile);
                setPortrait(s.portrait);
                setEdit(true);
              }}
            />
          ) : (
            <>
              <View style={st.row}>
                {portrait && <Image source={{ uri: portrait }} style={{ width: 54, height: 54, borderRadius: 27 }} />}
                <Pill
                  small
                  kind="outline"
                  title="انتخاب عکس"
                  onPress={async () => {
                    const r = await ImagePicker.launchImageLibraryAsync({
                      mediaTypes: ['images'],
                      allowsEditing: true,
                      aspect: [1, 1],
                    });
                    if (!r.canceled) setPortrait(await photoData(r.assets[0].uri, 256));
                  }}
                />
                {portrait && <IconBtn n="trash" label="حذف عکس" onPress={() => setPortrait(undefined)} />}
              </View>
              <TextInput
                style={st.input}
                value={profile.name}
                onChangeText={(name) => setProfile({ ...profile, name })}
                placeholder="نام و نام خانوادگی"
              />
              <TextInput
                style={st.input}
                value={profile.city}
                onChangeText={(city) => setProfile({ ...profile, city })}
                placeholder="شهر"
              />
              <TextInput
                style={st.input}
                value={profile.instagram ?? ''}
                onChangeText={(instagram) => setProfile({ ...profile, instagram })}
                placeholder="اینستاگرام (اختیاری)"
              />
              <TextInput
                style={st.input}
                value={profile.fit ?? ''}
                onChangeText={(fit) => setProfile({ ...profile, fit })}
                placeholder="سایز و مدل دلخواه"
              />
              <Text style={st.h3}>سبک‌های محبوب</Text>
              {!!suggested.length && (
                <Text style={st.muted}>
                  {`پوشا از کمدت حدس می‌زند: ${suggested.map((x) => `${x.style} ${fa(Math.round(x.share * 100))}٪`).join(' · ')} (B10 و رنگ‌ها؛ برای افزودن روی سبک بزن)`}
                </Text>
              )}
              <View style={st.wrap}>
                {STYLES.map((v) => (
                  <Chip
                    key={v}
                    label={v}
                    on={profile.styles.includes(v)}
                    onPress={() => setProfile({ ...profile, styles: toggle(profile.styles, v) })}
                  />
                ))}
              </View>
              <Pill
                title="ذخیره تغییرات"
                onPress={() => {
                  up((x) => ({
                    ...x,
                    portrait,
                    profile: {
                      ...x.profile,
                      name: profile.name.trim(),
                      city: profile.city.trim(),
                      styles: profile.styles,
                      fit: profile.fit,
                      instagram: profile.instagram,
                      onboarded: true,
                      weather: profile.city === x.profile.city && x.profile.weather,
                    },
                  }));
                  setEdit(false);
                }}
              />
              <Pill kind="outline" title="انصراف" onPress={() => setEdit(false)} />
            </>
          )}
        </View>
        <View style={{ gap: 9 }}>
          <Row icon="dress" title="آواتار و اتاق پرو" onPress={() => router.push('/avatar')} />
          <Row icon="me" title="دوستان و حریم خصوصی" onPress={() => router.push('/community')} />
          <Row icon="help" title="راهنما و پشتیبانی" onPress={() => router.push('/help')} />
          <Row icon="bell" title="اعلان‌ها و فعالیت‌ها" onPress={() => router.push('/activity')} />
        </View>
        <View style={[st.card, { gap: 10 }]}>
          <Text style={st.h3}>آب‌وهوای {s.profile.city}</Text>
          <Text style={st.muted}>
            {cityCoords(s.profile.city)
              ? 'با فعال‌سازی، مختصات تقریبی مرکز شهر به Open-Meteo فرستاده می‌شود.'
              : 'پیش‌بینی برای این شهر در دسترس نیست.'}
          </Text>
          <Pill
            kind="outline"
            disabled={!cityCoords(s.profile.city)}
            title={s.profile.weather ? 'خاموش کردن' : 'هماهنگی با آب‌وهوا'}
            onPress={() => up((x) => ({ ...x, profile: { ...x.profile, weather: !x.profile.weather } }))}
          />
        </View>
        {!!s.labels?.length && (
          <Pill
            kind="outline"
            title={'پاک کردن آموزش محلی · ' + fa(s.labels.length)}
            onPress={() => up((x) => ({ ...x, labels: [] }))}
          />
        )}
        {Platform.OS !== 'web' && <ReminderSettings />}
        <View style={st.card}>
          {user ? (
            <>
              <Text style={st.h3}>{who}</Text>
              {guest?.wardrobe.some((g) => !byId(g.id)) && (
                <View style={{ gap: 10, marginVertical: 12 }}>
                  {transfer ? (
                    <>
                      <Text>
                        لباس‌ها و عکس‌های کمد مهمان به این حساب کپی و به سرور ارسال می‌شوند. نسخه مهمان باقی می‌ماند.
                      </Text>
                      <Pill
                        title="تأیید کپی و همگام‌سازی"
                        onPress={() => {
                          up((x) => ({
                            ...x,
                            wardrobe: [
                              ...x.wardrobe,
                              ...guest.wardrobe.filter((g) => !x.wardrobe.some((a) => a.id === g.id)),
                            ],
                          }));
                          setTransfer(false);
                          setGuest(null);
                        }}
                      />
                      <Pill kind="outline" title="انصراف" onPress={() => setTransfer(false)} />
                    </>
                  ) : (
                    <Pill kind="outline" title="کپی لباس‌های مهمان" onPress={() => setTransfer(true)} />
                  )}
                </View>
              )}
              <Text style={st.muted}>
                {status === 'syncing'
                  ? 'در حال همگام‌سازی…'
                  : status === 'offline'
                    ? 'آفلاین — بعداً همگام می‌شود'
                    : status === 'error'
                      ? 'همگام‌سازی ناموفق بود'
                      : lastSync
                        ? `همگام شد · ${new Date(lastSync).toLocaleTimeString('fa-IR')}`
                        : 'همگام'}
              </Text>
              <View style={[st.row, { marginTop: 10 }]}>
                <Btn title="همگام‌سازی" kind="ghost" onPress={sync} />
                <Btn title="خروج" kind="danger" onPress={() => client.auth.logout()} />
              </View>
            </>
          ) : (
            <>
              <Text style={st.h3}>کمدت را روی همه‌ی دستگاه‌ها داشته باش</Text>
              <Text style={[st.muted, { marginVertical: 6 }]}>
                کمد مهمان جدا می‌ماند. بعد از ورود، کمد حساب و عکس لباس‌های آن با سرور پوشا همگام می‌شوند.
              </Text>
              <Btn title="ورود / ثبت‌نام" onPress={() => router.push('/sign-in')} />
            </>
          )}
        </View>
        <Text style={[st.h3, { marginTop: 22 }]}>برنامه</Text>
        {s.plan.slice(-7).map((p) => (
          <Text key={p.id} style={st.muted}>
            {faDate(p.date)} — {p.title}
            {p.worn ? ' ✓' : ''}
          </Text>
        ))}
        <View style={{ marginTop: 24, gap: 10 }}>
          {s.wardrobe.some((g) => g.sample) && (
            <Btn title="حذف لباس‌های نمونه" kind="ghost" onPress={() => up(clearSamples)} />
          )}
          {user && (
            <Btn
              title="حذف حساب و همه‌ی داده‌های سرور"
              kind="danger"
              onPress={() =>
                Alert.alert('حذف حساب؟', 'همه‌ی داده‌های سرور پاک می‌شود و برگشت‌پذیر نیست.', [
                  { text: 'انصراف' },
                  {
                    text: 'حذف',
                    style: 'destructive',
                    onPress: () => client.auth.deleteAccount().catch((e) => Alert.alert(String(e.message))),
                  },
                ])
              }
            />
          )}
        </View>
      </Screen>
    </SafeAreaView>
  );
}
