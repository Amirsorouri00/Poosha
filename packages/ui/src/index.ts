// Poosha design tokens shared by web (CSS variables) and mobile (StyleSheet). v3: light-grey ground, white
// product cards, black ink and pills, a floating black dock with a silver stylist orb; blue only for selection ticks.
export * from './art.ts';
export const color = {
  bg: '#f1f1f0', card: '#ffffff', ink: '#111111', muted: '#6f6f6f', line: '#e7e7e5', soft: '#f3f3f2', panel: '#ffffff', dock: '#111111', dockMuted: '#9a9a9a',
  accent: '#111111', accentInk: '#ffffff', gold: '#8a6d3b', danger: '#b3261e', ok: '#2e7d5b', aiBg: '#f3f3f2', aiInk: '#111111',
  sel: '#2f5bea', sheet: '#1c1b1a', warn: '#b54708',
} as const;
/** Line icons (24x24 paths) used by web and mobile. */
export const icons: Record<string, string> = {
  bell:'M5 10a7 7 0 0 1 14 0c0 5 2 6 2 7H3c0-1 2-2 2-7M10 20q2 3 4 0',
  dress:'M9 3v3l-2 3 2 3-4 9h14l-4-9 2-3-2-3V3M9 6q3 4 6 0M9 12h6',
  help:'M12 21a9 9 0 1 0 0-18 9 9 0 1 0 0 18M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01',
  home: 'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z', closet: 'M8 4 4 6v4h3v10h10V10h3V6l-4-2c-1 2-7 2-8 0z',
  stylist: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z',
  discover: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18', camera: 'M3 7h4l2-3h6l2 3h4v14H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', select: 'M4 4h16v16H4zM8 12l3 3 5-6', filter: 'M4 6h16M7 12h10M10 18h4',
  chev: 'm6 9 6 6 6-6', back: 'm9 5 7 7-7 7', more: 'M5 12h.01M12 12h.01M19 12h.01', check: 'M5 12l5 5 9-10', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', video: 'M3 7h12v10H3zM15 10l6-3v10l-6-3', receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  warn: 'M12 4 2 20h20zM12 10v4M12 17h.01', bookmark: 'M6 3h12v18l-6-4-6 4z', cal: 'M4 5h16v16H4zM8 2v6m8-6v6M4 10h16',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  down: 'M10 15v4a3 3 0 0 0 3 3l4-9V2H6.7a2 2 0 0 0-2 1.7l-1.4 9A2 2 0 0 0 5.3 15zM17 2h3v11h-3', send: 'M3 12h14m-6-6 6 6-6 6', up: 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.3a2 2 0 0 0 2-1.7l1.4-9A2 2 0 0 0 18.7 9zM7 22H4V11h3', sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4', swap: 'M4 8h15l-4-4M20 16H5l4 4', spark: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z',
};
/** Filled silhouettes per garment category, for items without a photo. */
export const silhouettes: Record<string, string> = {
  top: 'M8 3 3 6l-2 5 5 2 2-3v11h8V10l2 3 5-2-2-5-5-3c-1 3-7 3-8 0z', bottom: 'M6 2h12l1 20h-5l-2-12-2 12H5z',
  dress: 'M9 2h6l-1 5 5 15H5l5-15z', layer: 'M8 2 2 6v16h6V9l4 4 4-4v13h6V6l-6-4-4 4z', shoes: 'M2 15c3 0 5-3 6-7h4c0 3 2 5 6 5 2 0 4 1 4 4v2H2z',
  bag: 'M4 8h16l1 13H3zM8 8V5a4 4 0 0 1 8 0v3', accessory: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
};
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 } as const;
export const font = { family: 'Vazirmatn', size: { caption: 12, body: 15, title: 18, h2: 22, h1: 26, display: 32 }, weight: { regular: '400', medium: '600', bold: '700', black: '800' } } as const;
export const shadow = { card: '0 1px 2px rgba(30,25,20,.05), 0 8px 24px rgba(30,25,20,.06)' } as const;
/** Dock order (rendered right to left in RTL); the stylist sits in the middle as the orb. Profile is the header avatar. */
export const tabs = [
  { key: 'today', label: 'امروز', icon: 'home' }, { key: 'discover', label: 'کشف', icon: 'bulb' }, { key: 'stylist', label: 'استایلیست', icon: 'orb' },
  { key: 'closet', label: 'کمد', icon: 'closet' }, { key: 'lookbook', label: 'لوک‌بوک', icon: 'bookmark' },
] as const;
/** CSS custom properties for the web app. */
export const cssVars = (): string =>
  ':root{' + Object.entries(color).map(([k, v]) => `--${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}:${v}`).join(';') + '}';
