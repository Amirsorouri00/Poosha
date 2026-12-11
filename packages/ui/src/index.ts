// Poosha design tokens shared by web (CSS variables) and mobile (StyleSheet). Final palette comes from M1 design approval.
export const color = {
  bg: '#f6f3ee', card: '#fffdf9', ink: '#1d1b19', muted: '#8a837a', line: '#e8e2d8', soft: '#efe9df',
  accent: '#1f2a44', accentInk: '#ffffff', gold: '#b08a4f', danger: '#b3261e', ok: '#2e7d5b', aiBg: '#ede7f7', aiInk: '#5b3f8c',
} as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 } as const;
export const font = { family: 'Vazirmatn', size: { caption: 12, body: 15, title: 18, h2: 22, h1: 26, display: 32 }, weight: { regular: '400', medium: '600', bold: '700', black: '800' } } as const;
export const shadow = { card: '0 1px 2px rgba(30,25,20,.05), 0 8px 24px rgba(30,25,20,.06)' } as const;
export const tabs = [
  { key: 'today', label: 'امروز' }, { key: 'closet', label: 'کمد' }, { key: 'stylist', label: 'استایلیست' },
  { key: 'discover', label: 'کشف' }, { key: 'me', label: 'من' },
] as const;
/** CSS custom properties for the web app. */
export const cssVars = (): string =>
  ':root{' + Object.entries(color).map(([k, v]) => `--${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}:${v}`).join(';') + '}';
