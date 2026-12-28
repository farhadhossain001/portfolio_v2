// Tiny authoring helper: joins scripts/_parts/<target>-NN.ext chunks into the final files.
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'scripts/_parts';
const targets = {
  'index-': 'index.html',
  'base-': 'css/base.css',
  'layout-': 'css/layout.css',
  'sections-': 'css/sections.css',
  'responsive-': 'css/responsive.css',
  'main-': 'js/main.js',
};

if (existsSync(dir)) {
  for (const [prefix, out] of Object.entries(targets)) {
    const parts = readdirSync(dir).filter((f) => f.startsWith(prefix)).sort();
    if (!parts.length) continue;
    const code = parts.map((f) => readFileSync(join(dir, f), 'utf8')).join('');
    writeFileSync(out, code);
    console.log(`${out.padEnd(24)} ${String(code.length).padStart(6)} chars  <- ${parts.length} part(s)`);
  }
  console.log('exists check:', Object.values(targets).map((f) => `${f}:${existsSync(f) ? statSync(f).size : 0}`).join('  '));
} else {
  console.log('no parts directory');
}
