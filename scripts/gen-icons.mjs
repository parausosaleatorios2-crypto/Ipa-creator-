// Gera os ícones PNG do PWA e do iOS a partir do monograma OY.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const mark = (color = '#B8F23B') => `
  <path d="M68.2 33.8 A30 30 0 1 0 76 54" stroke="${color}" stroke-width="9" stroke-linecap="round" fill="none"/>
  <path d="M46 56 L31 41" stroke="${color}" stroke-width="9" stroke-linecap="round"/>
  <path d="M46 56 L84 18" stroke="${color}" stroke-width="9" stroke-linecap="round"/>
  <path d="M46 56 L46 79" stroke="${color}" stroke-width="9" stroke-linecap="round"/>`;

// pad = fração de margem (maskable precisa de mais área segura)
const iconSvg = (pad = 0.2, rounded = false) => {
  const s = 100 * (1 - pad * 2);
  const o = 100 * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" ${rounded ? 'rx="22"' : ''} fill="#202321"/>
  <g transform="translate(${o} ${o}) scale(${s / 100})">${mark()}</g></svg>`;
};

const splashSvg = (w, h) => {
  const size = Math.min(w, h) * 0.22;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#202321"/>
  <g transform="translate(${(w - size) / 2} ${(h - size) / 2 - size * 0.25}) scale(${size / 100})">${mark()}</g>
  <text x="${w / 2}" y="${h / 2 + size * 0.75}" text-anchor="middle" fill="#FFFFFF" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${size * 0.32}" letter-spacing="${size * 0.06}">ORYON</text>
  </svg>`;
};

const out = async (svg, file, w, h = w) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(Buffer.from(svg)).resize(w, h).png().toFile(file);
  console.log('✓', file);
};

await out(iconSvg(0.2), 'public/icons/icon-192.png', 192);
await out(iconSvg(0.2), 'public/icons/icon-512.png', 512);
await out(iconSvg(0.28), 'public/icons/maskable-512.png', 512);
await out(iconSvg(0.2), 'public/icons/apple-touch-icon.png', 180);
await out(iconSvg(0.2), 'public/icons/badge-96.png', 96);
await out(iconSvg(0.2, true), 'public/favicon.png', 64);
await out(iconSvg(0.2), 'resources/icon-1024.png', 1024);
await out(splashSvg(2732, 2732), 'resources/splash-2732.png', 2732);
// Telas de abertura PWA (iPhone) — tamanhos mais comuns
for (const [w, h] of [[1290, 2796], [1179, 2556], [1284, 2778], [1170, 2532], [1125, 2436], [828, 1792], [750, 1334]]) {
  await out(splashSvg(w, h), `public/splash/splash-${w}x${h}.png`, w, h);
}
// Se o projeto iOS já existir, copia ícone e splash para o Xcode
const appIcon = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
if (fs.existsSync(appIcon)) {
  await out(iconSvg(0.2), `${appIcon}/AppIcon-512@2x.png`, 1024);
  const splash = 'ios/App/App/Assets.xcassets/Splash.imageset';
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'])
    await out(splashSvg(2732, 2732), `${splash}/${f}`, 2732);
}
