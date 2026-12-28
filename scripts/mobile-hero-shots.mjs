// Mobile hero pin QA: capture + measure the hero at --p values in one browser session.
// Usage: node scripts/mobile-hero-shots.mjs --w 390 --h 844 --prefix m390 --out <dir> [--mobile] [--ps 0,0.25,0.5,0.75,1]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchChrome, openCDP, createPage, sleep } from './_cdp.mjs';

const args = process.argv.slice(2);
const arg = (name, def) => { const i = args.indexOf(`--${name}`); return i < 0 ? def : args[i + 1]; };
const w = Number(arg('w', 390)), h = Number(arg('h', 844));
const out = String(arg('out', '.'));
const prefix = String(arg('prefix', `m${w}`));
const mobile = args.includes('--mobile') || w <= 860;
const reducedMotion = args.includes('--reduced');
const ps = String(arg('ps', '0,0.25,0.5,0.75,1')).split(',').map(Number);
mkdirSync(out, { recursive: true });
const url = 'http://127.0.0.1:5173/?v=' + Date.now();
const port = 9700 + (process.pid % 100);
const chrome = await launchChrome({ port, width: w, height: h });
try {
  const cdp = await openCDP(port);
  const page = await createPage(cdp, { width: w, height: h, mobile, reducedMotion });
  await page.goto(url, { settle: 600 });
  await sleep(2000);
  for (const frac of ps) {
    await page.evaluate(`(() => {
      const hero = document.querySelector('#home');
      const top = hero.getBoundingClientRect().top + scrollY;
      const view = document.querySelector('.hero__pin').offsetHeight || innerHeight;
      const range = Math.max(1, hero.offsetHeight - view);
      scrollTo({ top: Math.round(top + range * ${frac}), left: 0, behavior: 'instant' });
      return scrollY;
    })()`);
    await page.waitFrames(5);
    await sleep(220);
    const info = await page.evaluate(`(() => {
      const q = (s) => document.querySelector(s);
      const b = (s) => { const r = q(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
      const cs = (s) => getComputedStyle(q(s));
      const home = q('#home');
      return {
        p: home.style.getPropertyValue('--p'), cls: home.className, y: Math.round(scrollY), vh: innerHeight, cw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth,
        heroH: home.offsetHeight, pinTop: Math.round(q('.hero__pin').getBoundingClientRect().top),
        portrait: b('.hero__portrait'), giant: b('.hero__giant--back'), copy: b('.hero__copy'), label: b('.hero__label'), title: b('.hero__title'), intro: b('.hero__intro'), btns: b('.hero__btns'),
        btnW: [...document.querySelectorAll('.hero__btns .btn')].map(x => Math.round(x.getBoundingClientRect().width)),
        copyOp: (+cs('.hero__copy').opacity).toFixed(2), copyPE: cs('.hero__copy').pointerEvents,
        portraitT: cs('.hero__portrait').transform, giantW: Math.round(q('.hero__giant--back').getBoundingClientRect().width),
        backOp: (+cs('.hero__giant--back').opacity).toFixed(2), frontOp: (+cs('.hero__giant--front').opacity).toFixed(2),
        sat: (cs('.hero__portrait img').filter.match(/saturate\\(([\\d.]+)\\)/) || [])[1],
      };
    })()`);
    console.log(`p=${frac}`, JSON.stringify(info));
    await page.screenshot(join(out, `${prefix}-p${frac}.png`));
  }
  if (page.events.errors.length) console.log('ERRORS', JSON.stringify(page.events.errors));
  cdp.close();
} finally {
  await chrome.close();
}
