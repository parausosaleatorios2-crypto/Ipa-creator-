// Compila o app para a pasta dist/  (esbuild + Tailwind)
import { build } from 'esbuild';
import { compile } from 'tailwindcss';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true });

await build({
  entryPoints: ['src/main.tsx'], bundle: true, minify: true, format: 'iife', outfile: 'dist/app.js',
  jsx: 'automatic', target: ['es2020', 'safari15'], define: { 'process.env.NODE_ENV': '"production"' },
  nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean), legalComments: 'none', logLevel: 'warning',
});

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const candidates = [...new Set(walk('src').filter((f) => /\.tsx?$/.test(f)).flatMap((f) => readFileSync(f, 'utf8').split(/[\s"'`{}<>=;,]+/)))];
const compiler = await compile(readFileSync('src/styles.css', 'utf8'), {
  base: process.cwd(),
  loadStylesheet: async (id) => {
    const path = require.resolve(id === 'tailwindcss' ? 'tailwindcss/index.css' : id);
    return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
  },
});
writeFileSync('dist/app.css', compiler.build(candidates));

// telas de abertura do iPhone
let html = readFileSync('dist/index.html', 'utf8');
if (existsSync('public/splash')) {
  html = html.replace('<!--SPLASH-->', readdirSync('public/splash').map((f) => {
    const [w, h, r] = f.replace('.png', '').split('x').map(Number);
    return `<link rel="apple-touch-startup-image" href="./splash/${f}" media="(device-width: ${w / r}px) and (device-height: ${h / r}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)">`;
  }).join('\n  '));
}
writeFileSync('dist/index.html', html);

const hash = createHash('sha1').update(readFileSync('dist/app.js')).update(readFileSync('dist/app.css')).digest('hex').slice(0, 10);
writeFileSync('dist/sw.js', readFileSync('dist/sw.js', 'utf8').replace('__VERSION__', hash));
console.log(`dist/ pronto · app.js ${(statSync('dist/app.js').size / 1024) | 0} KB · app.css ${(statSync('dist/app.css').size / 1024) | 0} KB`);
