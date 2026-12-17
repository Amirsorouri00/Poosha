import { createContext, useContext, useEffect, useState } from 'react';
import { Text as NativeText, StyleSheet, type TextProps } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isLoaded } from 'expo-font';
const Locale = createContext({ rtl: false, toggle: () => {} });
export function Language({ children }: { children: React.ReactNode }) {
  const [rtl, set] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem('poosha.locale')
      .then((v) => set(v === 'fa'))
      .catch(() => {});
  }, []);
  return (
    <Locale.Provider
      value={{
        rtl,
        toggle: () => {
          set(!rtl);
          AsyncStorage.setItem('poosha.locale', rtl ? 'en' : 'fa').catch(() => {});
        },
      }}
    >
      {children}
    </Locale.Provider>
  );
}
export function useCopy() {
  const { rtl, toggle } = useContext(Locale);
  return {
    rtl,
    toggle,
    t: (en: string, fa: string) => (rtl ? fa : en),
    dir: rtl ? ('rtl' as const) : ('ltr' as const),
  };
}
export function Text({ style, children, ...props }: TextProps) {
  const { fontWeight, textAlign, fontFamily } = StyleSheet.flatten(style) || {};
  const persian = /[\u0600-\u06ff]/.test(Array.isArray(children) ? children.join('') : String(children));
  const bold = fontWeight === 'bold' || Number(fontWeight) >= 600;
  const family =
    fontFamily ??
    (persian
      ? bold
        ? 'VazirBold'
        : 'Vazir'
      : bold
        ? 'InterSemi'
        : Number(fontWeight) >= 500
          ? 'InterMedium'
          : 'Inter');
  return (
    <NativeText
      {...props}
      style={[
        { color: '#090909', fontSize: 14, letterSpacing: persian ? 0 : -0.28 },
        style,
        isLoaded(family) && { fontFamily: family, fontWeight: 'normal' },
        persian && (!textAlign || textAlign === 'left') && { textAlign: 'right', writingDirection: 'rtl' },
      ]}
    >
      {children}
    </NativeText>
  );
}
