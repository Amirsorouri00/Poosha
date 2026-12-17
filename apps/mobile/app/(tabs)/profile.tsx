import { useCallback, useState } from 'react';
import { View, Pressable, TextInput, ScrollView, Modal, Image } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { photoData } from '../../src/intake';
import { Text } from '../../src/type';
import { C, Icon, IconBtn, Pill, st } from '../../src/ui';
import { FlatLay } from '../../src/shell';
import { useStore, client } from '../../src/store';
import { center, Grip, Circle, useFrame, Search } from '../../src/frame';
import { openStudio, shareText, toggle as toggleId } from '../../src/studio';
export default function Profile() {
  const { s, up, user, byId } = useStore(),
    { t, dir, top, toggle } = useFrame();
  const [trip, view] = useState(false),
    [editing, edit] = useState(false),
    [photo, setPhoto] = useState(s.portrait),
    [avatar, setAvatar] = useState<string | null>(null),
    [social, setSocial] = useState<{ followers: number; following: number; handle: string }>(),
    [fields, set] = useState({ name: '', last: '', city: '', instagram: '' }),
    [q, search] = useState<string | null>(null),
    [reverse, sort] = useState(false),
    [selected, select] = useState<string[] | null>(null);
  const start = () => {
    const [name, ...last] = s.profile.name.split(' ');
    setPhoto(s.portrait);
    set({ name, last: last.join(' '), city: s.profile.city, instagram: s.profile.instagram ?? '' });
    edit(true);
  };
  useFocusEffect(
    useCallback(() => {
      let active = true;
      AsyncStorage.getItem('poosha.avatar:' + (user?.id ?? 'guest')).then((x) => active && setAvatar(x));
      if (user)
        client.social
          .me()
          .then((m) => client.social.profile(m.handle))
          .then((x) => active && setSocial(x))
          .catch(() => {});
      return () => {
        active = false;
      };
    }, [user]),
  );
  const save = () => {
    up((x) => ({
      ...x,
      portrait: photo,
      profile: {
        ...x.profile,
        name: (fields.name + ' ' + fields.last).trim(),
        instagram: fields.instagram,
        city: fields.city,
        weather: x.profile.city === fields.city && x.profile.weather,
        onboarded: true,
      },
    }));
    edit(false);
  };
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!r.canceled) setPhoto(await photoData(r.assets[0].uri, 256));
  };
  const face = (uri?: string | null, size = 96) => (
    <View
      style={[
        center,
        { width: size, height: size, borderRadius: size, backgroundColor: '#161616', overflow: 'hidden' },
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} />
      ) : (
        <Icon n="me" s={size * 0.88} fill="#aaa" c="#aaa" />
      )}
    </View>
  );
  const looks = s.saved.filter((l) => !q || l.title.toLowerCase().includes(q.toLowerCase()));
  if (reverse) looks.reverse();
  const share = () =>
    shareText(
      [s.profile.name, ...s.profile.styles, s.profile.instagram, social ? '@' + social.handle : '']
        .filter(Boolean)
        .join(' · '),
    );
  return (
    <View style={{ flex: 1, direction: dir, paddingTop: top }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
      >
        <View style={[st.row, { height: 56, justifyContent: 'space-between' }]}>
          <Text style={st.h1}>{t('Profile', 'نمایه')}</Text>
          <IconBtn n="gear" label={t('Settings', 'تنظیمات')} onPress={() => router.push('/me')} />
        </View>
        <View style={[st.row, { marginTop: 22, gap: 20 }]}>
          <Pressable onPress={start}>
            {face(s.portrait)}
            <View
              style={{
                position: 'absolute',
                bottom: -2,
                end: -4,
                borderRadius: 24,
                borderColor: 'white',
                borderWidth: 2,
              }}
            >
              {face(avatar, 38)}
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 21 }}>
            <Text style={{ fontWeight: '500' }}>{s.profile.name || t('My profile', 'نمایه من')}</Text>
            <View style={st.row}>
              {(
                [
                  [s.saved.length, t('looks', 'استایل'), '/lookbook'],
                  [avatar ? 1 : 0, t('avatars', 'آواتار'), '/avatar'],
                  [s.wardrobe.length, t('items', 'لباس'), '/closet'],
                ] as const
              ).map(([v, k, path]) => (
                <Pressable style={{ flex: 1 }} key={k} onPress={() => router.navigate(path)}>
                  <Text style={{ fontWeight: '500' }}>{v}</Text>
                  <Text style={{ fontSize: 12, marginTop: 4 }}>{k}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
        <Pressable onPress={() => router.push('/community')} style={{ marginTop: 26, gap: 5 }}>
          <Text>
            {social?.followers ?? 0} {t('followers', 'دنبال‌کننده')} {social?.following ?? 0}{' '}
            {t('following', 'دنبال‌شده')}
          </Text>
          <Text style={{ fontSize: 12, color: '#939393' }}>
            {user?.email ?? user?.phone ?? t('Guest profile', 'حساب مهمان')}
          </Text>
        </Pressable>
        <View style={[st.row, { marginVertical: 14, gap: 5 }]}>
          {[t('Edit profile', 'ویرایش نمایه'), t('Share profile', 'اشتراک نمایه'), ''].map((l, i) => (
            <Pressable
              key={i}
              style={[
                center,
                {
                  flex: i === 2 ? 0 : 1,
                  minWidth: 38,
                  height: 36,
                  borderRadius: 5,
                  borderWidth: 1,
                  borderColor: C.line,
                },
              ]}
              onPress={[start, share, () => router.push('/community')][i]}
            >
              {l ? <Text style={{ fontSize: 13, fontWeight: '500' }}>{l}</Text> : <Icon n="me" s={18} />}
            </Pressable>
          ))}
        </View>
        {!s.portrait && (
          <Pressable
            onPress={start}
            style={[st.row, { padding: 12, borderWidth: 1, borderColor: C.line, borderRadius: 5 }]}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontSize: 13, fontWeight: '500' }}>
                {t('Your profile is almost complete', 'نمایه‌ات تقریباً کامل شده')}
              </Text>
              <Text style={{ fontSize: 12, color: C.muted }}>
                {t('Add a photo to finish setting up your account', 'برای تکمیل نمایه عکس اضافه کن')}
              </Text>
            </View>
            <Icon n="right" s={16} />
          </Pressable>
        )}
        <View style={[st.row, { height: 69, justifyContent: 'space-around' }]}>
          {[t('Looks', 'استایل‌ها'), t('Trips', 'سفرها')].map((l, i) => (
            <Pressable
              key={l}
              onPress={() => {
                view(!!i);
                select(null);
                search(null);
              }}
              style={[center, { width: 112, height: 44, borderBottomWidth: trip === !!i ? 2 : 0 }]}
            >
              <Text style={{ fontSize: 16, fontWeight: trip === !!i ? '600' : '400' }}>{l}</Text>
            </Pressable>
          ))}
        </View>
        {trip ? (
          <>
            <Pill title={t('Plan a trip', 'سفر تازه')} icon="plus" onPress={() => router.push('/trip-new')} />
            {s.trips?.map((x) => (
              <Pressable
                key={x.id}
                style={st.card}
                onPress={() => router.push({ pathname: '/trip', params: { id: x.id } })}
              >
                <Text>{x.title}</Text>
              </Pressable>
            ))}
          </>
        ) : (
          <>
            <View style={[st.row, { height: 52 }]}>
              {q !== null ? (
                <Search autoFocus value={q} onChangeText={search} placeholder={t('Search looks', 'جستجو')} />
              ) : (
                <Pressable style={[st.row, { flex: 1 }]} onPress={() => sort(!reverse)}>
                  <Text style={{ fontSize: 13 }}>{reverse ? t('Oldest', 'قدیمی‌ترین') : t('Newest', 'جدیدترین')}</Text>
                  <Icon n="chev" s={13} />
                </Pressable>
              )}
              <IconBtn
                n={q === null ? 'search' : 'close'}
                size={32}
                label="Search"
                onPress={() => search(q === null ? '' : null)}
              />
              <IconBtn n="sliders" size={32} label="Lookbook" onPress={() => router.push('/lookbook')} />
              <Text onPress={() => select(selected ? null : [])}>
                {selected ? t('Cancel', 'لغو') : t('Select', 'انتخاب')}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>
              {looks.map((l) => (
                <Pressable
                  key={l.id}
                  onPress={() => (selected ? select(toggleId(selected, l.id)) : openStudio(l.ids, { look: l.id }))}
                  style={[
                    center,
                    {
                      width: '33%',
                      height: 217,
                      backgroundColor: C.panel,
                      borderWidth: selected?.includes(l.id) ? 2 : 0,
                      borderColor: C.sel,
                    },
                  ]}
                >
                  <FlatLay ids={l.ids} byId={byId} height={180} />
                </Pressable>
              ))}
            </View>
            {selected ? (
              <Pill
                disabled={!selected.length}
                title={t('Share', 'اشتراک')}
                onPress={() =>
                  shareText(
                    looks
                      .filter((x) => selected.includes(x.id))
                      .map((x) => x.title)
                      .join('\n'),
                  )
                }
              />
            ) : (
              <View style={[st.row, { marginTop: 16 }]}>
                <Pill
                  style={{ flex: 1 }}
                  icon="plus"
                  title={t('Create look', 'ساخت استایل')}
                  onPress={() => openStudio()}
                />
                <Pill
                  style={{ flex: 1, backgroundColor: C.panel }}
                  kind="white"
                  title={t('Collections', 'مجموعه‌ها')}
                  onPress={() => router.push('/lookbook?section=cols')}
                />
              </View>
            )}
          </>
        )}
        <View style={[st.row, { justifyContent: 'space-around', marginVertical: 24 }]}>
          <Text onPress={() => router.push('/plan')}>{t('Calendar', 'تقویم')}</Text>
          <Text onPress={() => router.push('/me')}>{user ? t('Settings', 'تنظیمات') : t('Sign in', 'ورود')}</Text>
          <Text onPress={toggle}>{t('فارسی', 'English')}</Text>
          <Text onPress={() => router.push('/agents')}>{t('Agents', 'عامل‌ها')}</Text>
        </View>
      </ScrollView>
      <Modal visible={editing} animationType="slide" transparent onRequestClose={() => edit(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', direction: dir }}>
          <Pressable onPress={() => edit(false)} style={{ flex: 1, backgroundColor: '#0004' }} />
          <View
            style={{
              height: '73%',
              backgroundColor: '#2b2b2b',
              borderTopLeftRadius: 40,
              borderTopRightRadius: 40,
              paddingHorizontal: 16,
            }}
          >
            <Grip />
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Circle icon="close" dark label="Cancel" onPress={() => edit(false)} />
              <Circle icon="check" label="Save profile" onPress={save} />
            </View>
            <ScrollView
              automaticallyAdjustKeyboardInsets
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 42 }}
            >
              <View style={[st.row, center, { gap: 24, marginVertical: 30 }]}>
                {[t('Profile', 'نمایه'), t('Avatar', 'آواتار')].map((l, i) => (
                  <Pressable
                    key={l}
                    style={center}
                    onPress={
                      i
                        ? () => {
                            edit(false);
                            router.push('/avatar');
                          }
                        : pick
                    }
                  >
                    {face(i ? avatar : photo)}
                    <View
                      style={[
                        center,
                        {
                          position: 'absolute',
                          end: -1,
                          top: 65,
                          backgroundColor: '#555',
                          width: 30,
                          height: 30,
                          borderRadius: 18,
                        },
                      ]}
                    >
                      <Icon n="pencil" s={14} c="white" />
                    </View>
                    <Text style={{ color: '#ddd', fontSize: 12, marginTop: 10 }}>{l}</Text>
                  </Pressable>
                ))}
              </View>
              {(['name', 'last', 'city', 'instagram'] as const).map((k, i) => (
                <View key={k}>
                  {i !== 1 && (
                    <Text style={{ color: 'white', marginTop: 22, marginBottom: 10 }}>
                      {[t('Name', 'نام'), '', t('Location', 'مکان'), 'Instagram'][i]}
                    </Text>
                  )}
                  {i === 2 && (
                    <Text style={{ fontSize: 12, color: '#bbb', marginBottom: 14 }}>
                      {t(
                        'Poosha uses your location for local weather recommendations when enabled.',
                        'برای پیشنهاد بر اساس آب‌وهوا، شهر را وارد کن.',
                      )}
                    </Text>
                  )}
                  <TextInput
                    placeholder={['First name', 'Last name', 'City', '@'][i]}
                    placeholderTextColor="#ddd"
                    value={fields[k]}
                    onChangeText={(v) => set({ ...fields, [k]: v })}
                    style={{
                      backgroundColor: '#717171',
                      height: 53,
                      paddingHorizontal: 14,
                      color: 'white',
                      fontSize: 16,
                      borderBottomWidth: 1,
                      textAlign: dir === 'rtl' ? 'right' : 'left',
                    }}
                  />
                </View>
              ))}
              {photo && (
                <Text style={{ color: 'white', marginTop: 20 }} onPress={() => setPhoto(undefined)}>
                  {t('Remove photo', 'حذف عکس')}
                </Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
