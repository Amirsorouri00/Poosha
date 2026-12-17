// Receipt / order import on the phone: paste the text of a receipt, order email or SMS; Poosha lists the
// clothes it names (prices, totals and sizes ignored) and the user ticks what to add. Text stays on the phone.
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { CATEGORIES, COLORS, fa, upsertGarment, type Category } from '@poosha/core';
import { parseReceipt, type ReceiptItem } from '@poosha/core/receipt';
import { useStore } from '../src/store';
import { C, Icon, IconBtn, Pic, Pill, tap } from '../src/ui';

type Row = ReceiptItem & { on: boolean };

const Chips = <K extends string>({
  items,
  value,
  onPick,
  warn,
}: {
  items: [K, string][];
  value?: K;
  onPick: (k: K) => void;
  warn?: boolean;
}) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
    {items.map(([k, l]) => (
      <Pressable
        key={k}
        onPress={() => {
          tap();
          onPick(k);
        }}
        style={{
          paddingHorizontal: 10,
          height: 30,
          borderRadius: 15,
          justifyContent: 'center',
          backgroundColor: k === value ? C.ink : C.soft,
          borderWidth: warn && !value ? 1 : 0,
          borderColor: C.warn,
        }}
      >
        <Text style={{ fontSize: 12.5, color: k === value ? '#fff' : C.ink }}>{l}</Text>
      </Pressable>
    ))}
  </ScrollView>
);

export default function Receipt() {
  const { up } = useStore();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const patch = (i: number, p: Partial<Row>) => setRows((r) => r && r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const chosen = rows?.filter((r) => r.on) ?? [];
  const add = () => {
    up((s) =>
      chosen.reduce(
        (st, r) =>
          upsertGarment(st, {
            name: r.name,
            category: r.category,
            color: r.color ?? 'grey',
            occasions: ['daily'],
            season: 'all',
            notes: 'از رسید خرید',
          }),
        s,
      ),
    );
    router.back();
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: 8,
          backgroundColor: '#fff',
        }}
      >
        <IconBtn n="close" label="بستن" onPress={() => router.back()} />
        <Text style={{ fontWeight: '600', fontSize: 16 }}>رسید خرید</Text>
        <View style={{ width: 40 }} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <Text style={{ color: C.muted, fontSize: 13.5, textAlign: 'left' }}>
            متن رسید، ایمیل یا پیامک سفارش را اینجا بچسبان. متن روی همین گوشی خوانده می‌شود و قیمت‌ها ذخیره نمی‌شوند.
            خواندن عکس رسید فعلاً فقط در نسخه‌ی وب است.
          </Text>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder={'مثلاً:\nشلوار جین راسته آبی  ۱٬۸۹۰٬۰۰۰ تومان\nکت تک پشمی سرمه‌ای  ۴٬۵۰۰٬۰۰۰ تومان'}
            placeholderTextColor={C.muted}
            accessibilityLabel="متن رسید"
            style={{
              marginTop: 10,
              minHeight: 150,
              maxHeight: 260,
              backgroundColor: '#fff',
              padding: 12,
              fontSize: 15,
              lineHeight: 24,
              textAlign: 'right',
              textAlignVertical: 'top',
            }}
          />
          <Pill
            title="پیدا کردن لباس‌ها"
            style={{ marginTop: 10 }}
            disabled={!text.trim()}
            onPress={() => setRows(parseReceipt(text).map((x) => ({ ...x, on: true })))}
          />
          {rows && !rows.length && (
            <Text style={{ color: C.warn, marginTop: 12, textAlign: 'left' }}>
              در این متن لباسی پیدا نشد. اگر نام لباس‌ها در رسید هست، متن را بررسی یا دستی اضافه کن.
            </Text>
          )}
          {rows && rows.length > 0 && (
            <View style={{ marginTop: 14, backgroundColor: '#fff' }}>
              {rows.map((r, i) => (
                <View
                  key={i}
                  style={{
                    flexDirection: 'row',
                    gap: 10,
                    padding: 10,
                    borderBottomWidth: 1,
                    borderBottomColor: C.line,
                    opacity: r.on ? 1 : 0.45,
                  }}
                >
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: r.on }}
                    accessibilityLabel={'افزودن ' + r.name}
                    onPress={() => {
                      tap();
                      patch(i, { on: !r.on });
                    }}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 6,
                      marginTop: 4,
                      backgroundColor: r.on ? C.ink : '#fff',
                      borderWidth: 1.5,
                      borderColor: C.ink,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {r.on && <Icon n="check" s={14} c="#fff" w={2.6} />}
                  </Pressable>
                  <Pic g={{ name: r.name, category: r.category, color: r.color ?? 'grey' }} w={52} h={62} bg={C.soft} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <TextInput
                      value={r.name}
                      onChangeText={(v) => patch(i, { name: v })}
                      accessibilityLabel="نام"
                      style={{
                        borderWidth: 1,
                        borderColor: C.line,
                        borderRadius: 10,
                        paddingHorizontal: 10,
                        height: 36,
                        textAlign: 'right',
                      }}
                    />
                    <Chips
                      items={Object.entries(CATEGORIES) as [Category, string][]}
                      value={r.category}
                      onPick={(k) => patch(i, { category: k })}
                    />
                    <Chips
                      items={Object.entries(COLORS).map(([k, v]) => [k, v.label] as [string, string])}
                      value={r.color}
                      onPick={(k) => patch(i, { color: k })}
                      warn
                    />
                    {!r.color && <Text style={{ fontSize: 12, color: C.warn, textAlign: 'left' }}>رنگ را انتخاب کن</Text>}
                    {r.qty > 1 && (
                      <Text style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>{fa(r.qty)} عدد در رسید</Text>
                    )}
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
        {chosen.length > 0 && (
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24 }}>
            <Pill title={`افزودن ${fa(chosen.length)} لباس به کمد`} onPress={add} />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
