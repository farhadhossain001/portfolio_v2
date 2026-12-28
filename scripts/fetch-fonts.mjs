// Downloads latin woff2 subsets from Google Fonts and writes a self-hosted fonts.css
import { mkdir, writeFile, readdir, unlink } from 'node:fs/promises';

const FAMILIES = [
  'Antonio:wght@100..700',
  'Instrument+Sans:ital,wght@0,400..700;1,400..700',
  'Instrument+Serif:ital@0;1',
  'DM+Mono:wght@300;400;500',
];
const url = `https://fonts.googleapis.com/css2?${FAMILIES.map(f => 'family=' + f).join('&')}&display=swap`;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const css = await (await fetch(url, { headers: { 'User-Agent': UA } })).text();
const blocks = css.split('/*').filter(b => b.trim().startsWith('latin */'));
let out = '/* Self-hosted webfonts (latin subset) — Antonio, Instrument Sans, Instrument Serif, DM Mono (SIL OFL) */\n';
await mkdir('fonts', { recursive: true });
for (const f of await readdir('fonts')) await unlink(`fonts/${f}`);

let n = 0;
for (const block of blocks) {
  const fam = /font-family:\s*'([^']+)'/.exec(block)?.[1];
  const style = /font-style:\s*(\w+)/.exec(block)?.[1] ?? 'normal';
  const weight = /font-weight:\s*([^;]+);/.exec(block)?.[1]?.trim();
  const src = /url\((https:[^)]+)\)\s*format\('woff2'\)/.exec(block)?.[1];
  const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1];
  if (!src) continue;
  const slug = fam.toLowerCase().replace(/\s+/g, '-');
  const file = `${slug}-${weight.replace(/\s+/g, '_')}-${style}.woff2`;
  const buf = Buffer.from(await (await fetch(src)).arrayBuffer());
  await writeFile(`fonts/${file}`, buf);
  out += `@font-face{font-family:'${fam}';font-style:${style};font-weight:${weight};font-display:swap;src:url('./${file}') format('woff2');unicode-range:${range}}\n`;
  n++;
  console.log('saved', file, buf.length);
}
await writeFile('fonts/fonts.css', out);
console.log('faces:', n);
