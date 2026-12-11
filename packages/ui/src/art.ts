// Product-shot style garment illustrations (independently drawn) for sample items and items without a photo.
// Returns a standalone SVG string: web shows it as a data URI, mobile renders it with react-native-svg's SvgXml.

type Kind = 'shirt' | 'tee' | 'knit' | 'blazer' | 'trench' | 'trousers' | 'jeans' | 'joggers' | 'dress' | 'oxford' | 'sneaker' | 'loafer' | 'tote' | 'crossbody' | 'scarf';

const mix = (hex: string, to: number, k: number) => {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * k));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
};
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 170; };

/** Picks a drawing from the garment's Persian name, falling back to its category. */
export function artKind(name: string, category: string): Kind {
  const has = (w: string) => name.includes(w);
  if (category === 'dress' || has('پیراهن بلند') || has('مانتو')) return 'dress';
  if (has('تی‌شرت') || has('تیشرت')) return 'tee';
  if (has('بافت') || has('پلیور') || has('سویشرت')) return 'knit';
  if (has('بارانی') || has('پالتو')) return 'trench';
  if (has('کت') && !has('کتانی')) return 'blazer';
  if (has('جین')) return 'jeans';
  if (has('ورزشی') || has('اسلش')) return 'joggers';
  if (has('کتانی') || has('اسنیکر')) return 'sneaker';
  if (has('لوفر')) return 'loafer';
  if (has('کراس') || has('دوشی') && has('کوچک')) return 'crossbody';
  if (has('شال') || has('روسری')) return 'scarf';
  return ({ top: 'shirt', bottom: 'trousers', layer: 'blazer', shoes: 'oxford', bag: 'tote', accessory: 'scarf', dress: 'dress' } as Record<string, Kind>)[category] ?? 'shirt';
}

export function garmentSvg(kind: Kind, hex: string): string {
  const base = hex, dark = mix(hex, 0, 0.28), seam = light(hex) ? mix(hex, 0, 0.22) : mix(hex, 255, 0.16), deep = mix(hex, 0, 0.45);
  const shade = `<defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient></defs>`;
  const body = (d: string) => `<path d="${d}" fill="${base}"/><path d="${d}" fill="url(#h)"/><path d="${d}" fill="url(#v)"/>`;
  const line = (d: string, w = 1.2, c = seam, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  const dots = (pts: [number, number][], r = 2.2, c = deep) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
  const shadow = (cx: number, cy: number, rx: number) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="5" fill="#000" opacity=".07"/>`;
  let g = '';
  switch (kind) {
    case 'shirt': {
      const d = 'M76 26 Q100 42 124 26 L156 40 Q168 46 172 60 L188 168 L166 176 L148 100 L150 208 Q100 216 50 208 L52 100 L34 176 L12 168 L28 60 Q32 46 44 40 Z';
      g = body(d) + `<path d="M76 26 L100 50 L90 62 L68 34 Z M124 26 L100 50 L110 62 L132 34 Z" fill="${dark}"/>` + line('M100 50 V210') + dots([[103, 74], [103, 100], [103, 126], [103, 152], [103, 178]]) + line('M16 158 L36 166 M184 158 L164 166') + line('M52 100 Q46 80 44 60 M148 100 Q154 80 156 60', 1);
      break;
    }
    case 'tee': {
      const d = 'M78 30 Q100 46 122 30 L158 42 L188 86 L162 102 L150 86 L150 206 L50 206 L50 86 L38 102 L12 86 L42 42 Z';
      g = body(d) + line('M78 30 Q100 52 122 30', 3, dark) + line('M50 86 Q48 66 44 50 M150 86 Q152 66 156 50', 1) + line('M14 84 L40 100 M186 84 L160 100') + line('M52 198 H148', 1);
      break;
    }
    case 'knit': {
      const d = 'M74 28 Q100 46 126 28 L160 42 Q170 48 172 62 L190 172 L166 180 L150 104 L152 196 L48 196 L50 104 L34 180 L10 172 L28 62 Q30 48 40 42 Z';
      const rib = (x1: number, x2: number, y: number, h: number) => Array.from({ length: Math.floor((x2 - x1) / 5) }, (_, i) => line(`M${x1 + i * 5 + 2} ${y} v${h}`, 0.9)).join('');
      g = body(d) + `<path d="M48 196 H152 L153 212 H47 Z" fill="${dark}"/>` + rib(48, 152, 198, 12) + line('M74 28 Q100 54 126 28', 4, dark) + `<path d="M10 172 L34 180 L31 192 L6 184 Z M190 172 L166 180 L169 192 L194 184 Z" fill="${dark}"/>` + line('M60 60 Q100 74 140 60 M58 90 Q100 104 142 90 M56 120 Q100 134 144 120 M54 150 Q100 164 146 150', 0.6);
      break;
    }
    case 'blazer': case 'trench': {
      const long = kind === 'trench', hem = long ? 228 : 210;
      const d = `M72 24 L100 34 L128 24 L160 38 Q172 44 174 60 L190 ${long ? 182 : 172} L168 ${long ? 188 : 180} L152 104 L154 ${hem} Q100 ${hem + 6} 46 ${hem} L48 104 L32 ${long ? 188 : 180} L10 ${long ? 182 : 172} L26 60 Q28 44 40 38 Z`;
      g = body(d) + `<path d="M84 30 L100 118 L116 30 Z" fill="${deep}"/>` + `<path d="M72 24 L86 30 L100 118 L80 72 L66 70 L74 52 Z M128 24 L114 30 L100 118 L120 72 L134 70 L126 52 Z" fill="${dark}"/>`
        + line(`M100 118 V${hem + 2}`) + (long ? line('M48 128 H152', 7, dark) + `<rect x="94" y="122" width="12" height="12" rx="2" fill="none" stroke="${deep}" stroke-width="1.6"/>` + dots([[86, 150], [114, 150], [86, 176], [114, 176]], 2.6) : dots([[104, 140]], 3))
        + line(`M58 ${long ? 170 : 160} H82 M118 ${long ? 170 : 160} H142`, 2.2, dark) + line('M48 104 Q42 80 40 60 M152 104 Q158 80 160 60', 1) + line(`M14 ${long ? 170 : 160} L34 ${long ? 178 : 168} M186 ${long ? 170 : 160} L166 ${long ? 178 : 168}`);
      break;
    }
    case 'trousers': case 'jeans': case 'joggers': {
      const jog = kind === 'joggers', jean = kind === 'jeans';
      const d = jog ? 'M58 18 H142 L150 206 L116 210 L102 74 L98 74 L84 210 L50 206 Z' : jean ? 'M54 18 H146 L156 228 L112 228 L101 78 L99 78 L88 228 L44 228 Z' : 'M58 18 H142 L152 228 L112 228 L101 74 L99 74 L88 228 L48 228 Z';
      g = body(d) + `<path d="M${jean ? 54 : 58} 18 H${jean ? 146 : 142} L${jean ? 147 : 143} 32 H${jean ? 53 : 57} Z" fill="${dark}"/>`
        + (jog ? `<path d="M50 196 L84 199 L84 210 L50 206 Z M116 199 L150 196 L150 206 L116 210 Z" fill="${dark}"/>` + line('M92 32 Q90 46 96 52 M108 32 Q110 46 104 52', 1.2, '#fff') : '')
        + (jean ? line('M100 32 V70 M60 36 Q74 56 90 40 M140 36 Q126 56 110 40 M66 228 L74 80 M134 228 L126 80', 1.2, '#e3b36a', ' stroke-dasharray="3 3"') + dots([[62, 40], [138, 40]], 1.8, '#c9a25a') : line('M100 32 V70 M64 36 Q74 52 88 40 M136 36 Q126 52 112 40', 1) + line('M74 40 L70 226 M126 40 L130 226', 0.8))
        + dots([[100, 25]], 2.2);
      break;
    }
    case 'dress': {
      const d = 'M82 14 Q100 26 118 14 L130 20 L134 70 Q130 92 122 104 L170 226 Q100 236 30 226 L78 104 Q70 92 66 70 L70 20 Z';
      g = body(d) + line('M74 104 Q100 112 126 104', 3, dark) + line('M100 110 Q96 170 84 228 M100 110 Q106 170 118 228', 0.8) + line('M82 14 Q100 34 118 14', 2, dark);
      break;
    }
    case 'oxford': case 'sneaker': case 'loafer': {
      const sole = kind === 'sneaker' ? '#f4f4f2' : kind === 'loafer' ? mix(hex, 0, 0.5) : '#2a2522';
      const shoe = (dx: number, dy: number, s: number) => {
        const t = (x: number, y: number) => `${dx + x * s} ${dy + y * s}`;
        const upper = kind === 'loafer' ? `M${t(8, 62)} Q${t(10, 44)} ${t(36, 42)} L${t(70, 38)} Q${t(96, 30)} ${t(118, 40)} Q${t(140, 52)} ${t(150, 64)} L${t(150, 76)} L${t(8, 76)} Z` : `M${t(8, 62)} Q${t(8, 34)} ${t(30, 30)} L${t(60, 26)} Q${t(76, 4)} ${t(100, 8)} L${t(108, 12)} Q${t(118, 40)} ${t(146, 54)} Q${t(156, 62)} ${t(154, 76)} L${t(8, 76)} Z`;
        const laces = kind === 'loafer' ? line(`M${t(60, 46)} Q${t(84, 52)} ${t(108, 46)}`, 2.2, dark) : line(`M${t(76, 18)} L${t(96, 22)} M${t(80, 26)} L${t(102, 30)} M${t(84, 34)} L${t(108, 38)} M${t(88, 42)} L${t(112, 46)}`, 1.4, kind === 'sneaker' ? mix(hex, 0, 0.25) : seam);
        return body(upper) + `<path d="M${t(6, 74)} L${t(156, 74)} Q${t(158, 84)} ${t(150, 86)} L${t(10, 86)} Q${t(4, 84)} ${t(6, 74)} Z" fill="${sole}" stroke="${kind === 'sneaker' ? '#d9d9d6' : 'none'}"/>` + laces + line(`M${t(14, 64)} Q${t(40, 58)} ${t(64, 60)}`, 0.9);
      };
      g = shadow(100, 196, 84) + shoe(36, 64, 0.9) + shoe(18, 104, 1.05);
      break;
    }
    case 'tote': {
      const d = 'M40 96 Q42 88 50 88 H150 Q158 88 160 96 L172 206 Q172 216 162 216 H38 Q28 216 28 206 Z';
      g = shadow(100, 220, 74) + line('M66 92 Q66 34 100 34 Q134 34 134 92', 7, dark) + line('M74 92 Q74 46 100 46 Q126 46 126 92', 2, seam) + body(d) + line('M40 110 H160', 1, seam, ' stroke-dasharray="3 3"') + `<rect x="92" y="104" width="16" height="10" rx="2" fill="#c9a25a"/>` + line('M66 92 V112 M134 92 V112', 3, dark);
      break;
    }
    case 'crossbody': {
      const d = 'M48 112 Q48 102 58 102 H142 Q152 102 152 112 V190 Q152 200 142 200 H58 Q48 200 48 190 Z';
      g = shadow(100, 206, 60) + line('M54 108 Q30 30 100 22 Q170 30 146 108', 3, dark) + body(d) + `<path d="M48 112 Q48 102 58 102 H142 Q152 102 152 112 V150 Q100 164 48 150 Z" fill="${dark}"/>` + `<rect x="94" y="146" width="12" height="12" rx="3" fill="#c9a25a"/>`;
      break;
    }
    case 'scarf': {
      const d = 'M70 20 H130 Q140 20 138 34 L126 150 L150 200 L118 206 L104 160 L96 160 L82 206 L50 200 L74 150 L62 34 Q60 20 70 20 Z';
      g = body(d) + line('M74 40 Q100 52 126 40 M76 70 Q100 82 124 70 M78 100 Q100 112 122 100', 0.8) + Array.from({ length: 8 }, (_, i) => line(`M${52 + i * 4} ${201 + (i % 2)} l-1 10 M${120 + i * 4} ${205 - (i % 2)} l1 10`, 1, dark)).join('');
      break;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">${shade}${g}</svg>`;
}

export const svgDataUri = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
