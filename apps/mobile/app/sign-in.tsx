import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Text } from '../src/type';
import { router } from 'expo-router';
import { client } from '../src/store';
import { Btn, C, st } from '../src/ui';

export default function SignIn() {
  const [target, setTarget] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'target' | 'code'>('target');
  const [err, setErr] = useState('');
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (f: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try {
      await f();
    } catch (e) {
      setErr((e as Error).message || 'خطا');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, padding: 24 }}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-end' }}>
        <Text style={{ fontSize: 22 }}>✕</Text>
      </Pressable>
      <Text style={[st.h1, { marginTop: 20 }]}>ورود به پوشا</Text>
      {step === 'target' ? (
        <>
          <Text style={[st.muted, { marginVertical: 8 }]}>
            کمد مهمان جدا می‌ماند. پس از ورود، عکس‌ها و لباس‌های حساب با سرور پوشا همگام می‌شوند.
          </Text>
          <TextInput
            style={st.input}
            value={target}
            onChangeText={setTarget}
            placeholder="you@example.com یا ۰۹۱۲…"
            autoCapitalize="none"
            keyboardType="email-address"
            autoFocus
          />
          <View style={{ height: 14 }} />
          <Btn
            title={busy ? '…' : 'ارسال کد'}
            disabled={busy || !target.trim()}
            onPress={() =>
              go(async () => {
                const r = await client.auth.requestOtp(target);
                setHint(r.devCode ? `حالت توسعه — کد: ${r.devCode}` : '');
                setStep('code');
              })
            }
          />
        </>
      ) : (
        <>
          <Text style={[st.muted, { marginVertical: 8 }]}>کد ۶ رقمی فرستاده‌شده به {target} را وارد کن.</Text>
          {hint ? <Text style={[st.muted, { color: C.aiInk }]}>{hint}</Text> : null}
          <TextInput
            style={[st.input, { letterSpacing: 8, textAlign: 'center', fontSize: 22 }]}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
          />
          <View style={{ height: 14 }} />
          <Btn
            title={busy ? '…' : 'ورود'}
            disabled={busy || code.length < 6}
            onPress={() =>
              go(async () => {
                await client.auth.verifyOtp(target, code);
                router.back();
              })
            }
          />
          <Pressable
            onPress={() => {
              setStep('target');
              setCode('');
            }}
            style={{ marginTop: 14 }}
          >
            <Text style={[st.muted, { textAlign: 'center' }]}>تغییر ایمیل/شماره</Text>
          </Pressable>
        </>
      )}
      {err ? (
        <View style={[st.notice, { backgroundColor: '#f8e6e4' }]}>
          <Text style={{ color: C.danger }}>{err}</Text>
        </View>
      ) : null}
    </View>
  );
}
