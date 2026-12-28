// Scroll through the page's main sections in one browser session, screenshot each, and report layout health.
// Usage: node scripts/verify-sections.mjs --w 1440 --h 900 --prefix d1440 --out <dir> [--mobile] [--only about,work]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchChrome, openCDP, createPage, sleep } from './_cdp.mjs';

const args = process.argv.slice(2);
const arg = (name, def) => { const i = args.indexOf(`--${name}`); if (i < 0) return def; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const w = Number(arg('w', 1440)), h = Number(arg('h', 900));
const outDir = String(arg('out', '.'));
const prefix = String(arg('prefix', `s${w}`));
const mobile = Boolean(arg('mobile', false));
const only = arg('only') ? String(arg('only')).split(',') : null;
const url = String(arg('url', 'http://127.0.0.1:5173/'));
const settle = Number(arg('wait', 1500));
mkdirSync(outDir, { recursive: true });

const sections = [
  { name: 'stats', sel: '.hero-stats', wait: 2000 },
  { name: 'about', sel: '#about' },
  { name: 'skills', sel: '#skills', wait: 2000 },
  { name: 'work', sel: '#work' },
  { name: 'work2', sel: '#workGrid .project:nth-child(3)', off: -120 },
  { name: 'process', sel: '#process' },
  { name: 'services', sel: '#services' },
  { name: 'contact', sel: '#contact' },
  { name: 'footer', sel: '.footer__cta' },
].filter((s) => !only || only.includes(s.name));

const port = 9500 + (process.pid % 300);
const chrome = await launchChrome({ port, width: w, height: h });
const report = {};
try {
  const cdp = await openCDP(port);
  const page = await createPage(cdp, { width: w, height: h, mobile });
  await page.goto(url, { settle: 700 });

  for (const s of sections) {
    const off = s.off || 0;
    const y = await page.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(s.sel)});
      if (!el) return -1;
      const h = document.documentElement; const prev = h.style.scrollBehavior; h.style.scrollBehavior = 'auto';
      const nav = parseFloat(getComputedStyle(h).getPropertyValue('--nav-h')) || 0;
      const pad = ${s.name === 'stats' ? 0 : 'nav + 6'};
      const raw = el.getBoundingClientRect().top + window.scrollY - pad + (${off});
      const y = Math.max(0, Math.round(raw));
      window.scrollTo(0, y);
      h.style.scrollBehavior = prev;
      return y;
    })()`);
    await page.waitFrames(3);
    await sleep(s.wait || settle);
    const shot = await page.screenshot(join(outDir, `${prefix}-${s.name}.png`));
    report[s.name] = { y, shot };
    console.log('section', s.name, 'y=', y, '->', shot);
  }

  // layout health at a few scroll positions
  const health = await page.evaluate(`(async () => {
    const h = document.documentElement;
    const res = { vw: innerWidth, vh: innerHeight, cw: h.clientWidth, sw: h.scrollWidth, sh: h.scrollHeight, offenders: [] };
    const y0 = window.scrollY;
    for (const y of [0, Math.round(h.scrollHeight * 0.25), Math.round(h.scrollHeight * 0.5), Math.round(h.scrollHeight * 0.75), h.scrollHeight]) {
      window.scrollTo(0, y);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (h.scrollWidth > h.clientWidth) res.offenders.push({ y, sw: h.scrollWidth });
    }
    // any visible element sticking out past the layout viewport (ignoring clipped marquee/menu internals)
    window.scrollTo(0, y0);
    const vw = h.clientWidth;
    document.querySelectorAll('body *').forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > vw + 1.5 || r.left < -1.5) {
        // skip elements fully inside an overflow-clipping ancestor
        let p = el.parentElement, clipped = false;
        while (p && p !== document.body) {
          const pc = getComputedStyle(p);
          if (/(hidden|clip|auto|scroll)/.test(pc.overflowX + pc.overflow)) { const pr = p.getBoundingClientRect(); if (pr.right <= vw + 1.5 && pr.left >= -1.5) { clipped = true; break; } }
          p = p.parentElement;
        }
        if (!clipped) res.offenders.push({ tag: el.tagName.toLowerCase(), cls: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || '', left: Math.round(r.left), right: Math.round(r.right) });
      }
    });
    res.offenders = res.offenders.slice(0, 15);
    return res;
  })()`);
  console.log('HEALTH', JSON.stringify(health));
  if (page.events.errors.length) console.log('ERRORS', JSON.stringify(page.events.errors));
  if (page.events.logs.length) console.log('LOGS', JSON.stringify(page.events.logs.slice(0, 10)));
  cdp.close();
} finally {
  await chrome.close();
}
