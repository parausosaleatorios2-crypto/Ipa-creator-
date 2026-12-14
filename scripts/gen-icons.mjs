// Gera os ícones e telas de abertura (PWA e iOS) a partir de public/oryon-mark.svg
// (planeta "O" com o Y vazado, órbita e estrela).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const base = fs.readFileSync('public/oryon-mark.svg', 'utf8');
const inner = base.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

/** Ícone quadrado (iOS e PWA aplicam a própria máscara de cantos). */
const square = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner.replace('rx="23"', 'rx="0"')}</svg>`;
/** Ícone com cantos arredondados (favicon / "any"). */
const rounded = () => base;
/** Maskable: arte reduzida para a área segura do Android. */
const maskable = () => {
  const bg = inner.match(/<rect[^>]*\/>/)[0].replace('rx="23"', 'rx="0"');
  const art = inner.replace(/<rect[^>]*\/>/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner.match(/<defs>[\s\S]*?<\/defs>/)[0]}${bg}<g transform="translate(14 14) scale(.72)">${art.replace(/<defs>[\s\S]*?<\/defs>/, '')}</g></svg>`;
};
const splash = (w, h) => {
  const size = Math.min(w, h) * 0.26;
  const x = (w - size) / 2, y = (h - size) / 2 - size * 0.3;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#F4F6F2"/>
  <circle cx="${w / 2}" cy="${y + size / 2}" r="${size * 0.95}" fill="#B8F23B" opacity=".18"/>
  <svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 100 100">${inner}</svg>
  <text x="${w / 2}" y="${y + size * 1.45}" text-anchor="middle" fill="#161917" font-family="Helvetica, Arial, sans-serif" font-weight="800" font-size="${size * 0.3}" letter-spacing="${size * 0.05}">ORYON</text>
  <text x="${w / 2}" y="${y + size * 1.72}" text-anchor="middle" fill="#4C7600" font-family="Georgia, serif" font-style="italic" font-size="${size * 0.17}">studio</text>
  </svg>`;
};

const out = async (svg, file, w, h = w) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(Buffer.from(svg), { density: 300 }).resize(w, h).png().toFile(file);
  console.log('✓', file);
};

await out(rounded(), 'public/icons/icon-192.png', 192);
await out(rounded(), 'public/icons/icon-512.png', 512);
await out(maskable(), 'public/icons/maskable-512.png', 512);
await out(square(), 'public/icons/apple-touch-icon.png', 180);
await out(rounded(), 'public/icons/badge-96.png', 96);
await out(rounded(), 'public/favicon.png', 64);
await out(square(), 'resources/icon-1024.png', 1024);
await out(splash(2732, 2732), 'resources/splash-2732.png', 2732);
for (const [w, h] of [[1290, 2796], [1179, 2556], [1284, 2778], [1170, 2532], [1125, 2436], [828, 1792], [750, 1334]]) {
  await out(splash(w, h), `public/splash/splash-${w}x${h}.png`, w, h);
}
// Projeto iOS (Xcode): ícone 1024 sem transparência e splash
const appIcon = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
if (fs.existsSync(appIcon)) {
  fs.mkdirSync(appIcon, { recursive: true });
  await sharp(Buffer.from(square()), { density: 300 }).resize(1024, 1024).flatten({ background: '#B8F23B' }).png().toFile(`${appIcon}/AppIcon-512@2x.png`);
  console.log('✓', `${appIcon}/AppIcon-512@2x.png`);
  const splashSet = 'ios/App/App/Assets.xcassets/Splash.imageset';
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'])
    await out(splash(2732, 2732), `${splashSet}/${f}`, 2732);
}
