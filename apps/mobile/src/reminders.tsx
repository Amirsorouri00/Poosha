// Local reminders: computed from this phone's data and scheduled on the phone. No push token, nothing leaves the device.
import { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Text } from './type';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { planReminders, timeLabel, type Reminders } from '@poosha/core/notify';
import { useStore } from './store';
import { C, Chip, st } from './ui';

const K = 'poosha.reminders';
if (Platform.OS !== 'web')
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });

export async function loadReminders(): Promise<Reminders> {
  try {
    return JSON.parse((await AsyncStorage.getItem(K)) || '{}');
  } catch {
    return {};
  }
}

/** Re-schedules after any data change (debounced) and opens the right screen on tap. */
export function ReminderSync() {
  const { s } = useStore();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const t = setTimeout(async () => {
      const r = await loadReminders();
      await Notifications.cancelAllScheduledNotificationsAsync();
      if (!r.daily && !r.trips) return;
      if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;
      for (const x of planReminders(s, r))
        await Notifications.scheduleNotificationAsync({
          identifier: x.id,
          content: { title: x.title, body: x.body, data: { route: x.route } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(x.at) },
        });
    }, 1500);
    return () => clearTimeout(t);
  }, [s]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((e) => {
      const r = e.notification.request.content.data?.route;
      if (typeof r === 'string') router.push(r as never);
    });
    return () => sub.remove();
  }, []);
  return null;
}

const TIMES: [number, number][] = [
  [7, 0],
  [7, 30],
  [8, 0],
  [8, 30],
  [9, 0],
  [10, 0],
];
export function ReminderSettings() {
  const { s, up } = useStore();
  const [r, setR] = useState<Reminders>({});
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    loadReminders().then(setR);
  }, []);
  const save = async (next: Reminders) => {
    if (next.daily || next.trips) {
      const p = await Notifications.requestPermissionsAsync();
      if (p.status !== 'granted') {
        setDenied(true);
        return;
      }
    }
    setDenied(false);
    setR(next);
    await AsyncStorage.setItem(K, JSON.stringify(next));
    up((x) => ({ ...x }));
  };
  const Toggle = ({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) => (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 5,
          borderWidth: 1.5,
          borderColor: C.ink,
          backgroundColor: on ? C.ink : 'transparent',
        }}
      />
      <Text style={{ flex: 1, textAlign: 'left' }}>{label}</Text>
    </Pressable>
  );
  const next = planReminders(s, r)[0];
  return (
    <View style={st.card}>
      <Text style={[st.h3, { textAlign: 'left' }]}>یادآورها</Text>
      <Toggle
        on={!!r.daily}
        label="استایل هر روز"
        onPress={() => save({ ...r, daily: r.daily ? undefined : { hour: 8, minute: 0 } })}
      />
      {r.daily && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
          {TIMES.map(([h, m]) => (
            <Chip
              key={h * 60 + m}
              label={timeLabel(h, m)}
              on={r.daily!.hour === h && r.daily!.minute === m}
              onPress={() => save({ ...r, daily: { hour: h, minute: m } })}
            />
          ))}
        </View>
      )}
      <Toggle on={!!r.trips} label="شب قبل از سفر (وضعیت چمدان)" onPress={() => save({ ...r, trips: !r.trips })} />
      <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left', marginTop: 4 }}>
        {denied
          ? 'اجازه‌ی اعلان داده نشد؛ از تنظیمات گوشی روشنش کن.'
          : next
            ? `بعدی: ${new Date(next.at).toLocaleString('fa-IR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}`
            : 'یادآورها روی همین گوشی زمان‌بندی می‌شوند؛ چیزی به سرور فرستاده نمی‌شود.'}
        {Platform.OS === 'web' ? ' (روی وب در دسترس نیست)' : ''}
      </Text>
      <Text style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
        هشدار کاهش قیمت تا وصل شدن فید مجاز فروشگاه خاموش است.
      </Text>
    </View>
  );
}
