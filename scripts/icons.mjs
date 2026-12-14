// Gera ícones e telas de abertura (usa o pacote sharp)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const sharp = createRequire(import.meta.url)('sharp');

const mark = (scale, color = '#fff') => `<g transform="translate(512 512) scale(${scale}) translate(-512 -512)" fill="none" stroke="${color}" stroke-width="92" stroke-linecap="round" stroke-linejoin="round">
  <path d="M352 776V248h196a160 160 0 0 1 0 320H352"/></g>`;
const svg = (inner) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${inner}</svg>`);
const icon = svg(`<rect width="1024" height="1024" fill="#111113"/>${mark(1)}`);
for (const d of ['public/icons', 'public/splash', 'ios-assets']) mkdirSync(d, { recursive: true });
const png = (src, size, out) => sharp(src).resize(size, size).png().toFile(out);
await png(icon, 180, 'public/icons/apple-touch-icon.png');
await png(icon, 192, 'public/icons/icon-192.png');
await png(icon, 512, 'public/icons/icon-512.png');
await png(svg(`<rect width="1024" height="1024" fill="#111113"/>${mark(0.75)}`), 512, 'public/icons/maskable-512.png');
await png(svg(mark(1.1)), 96, 'public/icons/badge.png');
await png(icon, 1024, 'ios-assets/icon-only.png');

const splash = async (w, h, out) => {
  const s = Math.round(Math.min(w, h) * 0.22);
  const badge = await sharp(svg(`<rect width="1024" height="1024" rx="230" fill="#111113"/>${mark(1)}`)).resize(s, s).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } }).composite([{ input: badge }]).png().toFile(out);
};
// iPhones atuais (largura x altura x densidade)
for (const [w, h, r] of [[750, 1334, 2], [828, 1792, 2], [1125, 2436, 3], [1170, 2532, 3], [1179, 2556, 3], [1206, 2622, 3], [1284, 2778, 3], [1290, 2796, 3], [1320, 2868, 3]])
  await splash(w, h, `public/splash/${w}x${h}x${r}.png`);
await splash(2732, 2732, 'ios-assets/splash.png');
console.log('ícones e splash gerados');
