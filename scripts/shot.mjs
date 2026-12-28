// CLI: capture a screenshot of the local site at a given viewport/scroll position via headless Chrome (CDP).
// Usage examples:
//   node scripts/shot.mjs --w 1440 --h 900 --y 0 --out out/hero-1440-0.png
//   node scripts/shot.mjs --w 390 --h 844 --mobile --p 1 --out out/mobile-mid.png --eval "innerWidth"
//   node scripts/shot.mjs --w 1440 --h 900 --sel "#work" --out out/work.png --full
import { launchChrome, openCDP, createPage, sleep } from './_cdp.mjs';

const args = process.argv.slice(2);
const arg = (name, def = undefined) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = args[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const num = (name, def) => { const v = arg(name); return v === undefined ? def : Number(v); };

const url = String(arg('url', 'http://127.0.0.1:5173/'));
const width = num('w', 1440);
const height = num('h', 900);
const port = num('port', 9340 + (process.pid % 200));
const out = arg('out', '');
const mobile = Boolean(arg('mobile', false));
const full = Boolean(arg('full', false));
const wait = num('wait', 700);
const format = String(arg('format', 'png'));
const evalExpr = arg('eval', '');
const settle = num('settle', 600);

const chrome = await launchChrome({ port, width, height });
try {
  const cdp = await openCDP(port);
  const page = await createPage(cdp, { width, height, mobile });
  await page.goto(url, { settle });
  await sleep(wait);

  if (arg('y') !== undefined) {
    await page.scrollToY(Number(arg('y')));
  } else if (arg('p') !== undefined) {
    const frac = Number(arg('p'));
    await page.evaluate(`(() => {
      const hero = document.querySelector('#home');
      const top = hero.getBoundingClientRect().top + window.scrollY;
      const range = Math.max(1, hero.offsetHeight - window.innerHeight);
      const h = document.documentElement; const prev = h.style.scrollBehavior; h.style.scrollBehavior = 'auto';
      window.scrollTo(0, Math.round(top + range * ${frac}));
      h.style.scrollBehavior = prev;
      return window.scrollY;
    })()`);
    await page.waitFrames(4);
  } else if (arg('sel') !== undefined) {
    const sel = String(arg('sel'));
    await page.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      const h = document.documentElement; const prev = h.style.scrollBehavior; h.style.scrollBehavior = 'auto';
      const y = el.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(h).getPropertyValue('--nav-h')) || 0) - 10;
      window.scrollTo(0, Math.round(y));
      h.style.scrollBehavior = prev;
      return window.scrollY;
    })()`);
    await page.waitFrames(3);
  }
  await sleep(num('after', 350));

  let info = null;
  const infoExpr = evalExpr || `(() => ({
    vw: innerWidth, vh: innerHeight,
    cw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
    sy: Math.round(window.scrollY),
    heroP: document.querySelector('#home')?.style.getPropertyValue('--p') || null,
    heroH: document.querySelector('#home')?.offsetHeight,
    heroCls: document.querySelector('#home')?.className,
  }))()`;
  try { info = await page.evaluate(String(infoExpr)); } catch (e) { info = { evalError: String(e) }; }
  console.log(JSON.stringify(info));

  if (out) {
    const path = await page.screenshot(String(out), { fullPage: full, format: format === 'jpeg' ? 'jpeg' : 'png', quality: 80 });
    console.log('saved', path);
  }
  if (page.events.errors.length) console.log('PAGE ERRORS', JSON.stringify(page.events.errors));
  if (page.events.logs.length) console.log('PAGE LOGS', JSON.stringify(page.events.logs.slice(0, 8)));
  cdp.close();
} finally {
  await chrome.close();
}
