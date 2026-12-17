import { Text as NativeText, StyleSheet, type TextProps } from 'react-native';
import { isLoaded } from 'expo-font';

export function Text({ style, ...props }: TextProps) {
  const { fontWeight, textAlign } = StyleSheet.flatten(style) || {};
  const family = fontWeight === 'bold' || Number(fontWeight) >= 600 ? 'VazirBold' : 'Vazir';
  return (
    <NativeText
      {...props}
      style={[
        { color: '#291f24' },
        style,
        isLoaded(family) && { fontFamily: family, fontWeight: 'normal' },
        (!textAlign || textAlign === 'left') && { textAlign: 'right', writingDirection: 'rtl' },
      ]}
    />
  );
}
