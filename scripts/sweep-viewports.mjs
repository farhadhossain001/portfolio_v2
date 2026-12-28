// Viewport sweep: load the site at many device sizes, check for overflow/overlap, optionally screenshot hero + scrolled state.
// Usage: node scripts/sweep-viewports.mjs --out <dir> [--shots]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchChrome, openCDP, createPage, sleep } from './_cdp.mjs';

const args = process.argv.slice(2);
const arg = (name, def) => { const i = args.indexOf(`--${name}`); if (i < 0) return def; return args[i + 1]; };
const outDir = arg('out', '.');
const shots = args.includes('--shots');
const url = 'http://127.0.0.1:5173/';
mkdirSync(outDir, { recursive: true });

const viewports = [
  [1920, 1080, false], [1440, 900, false], [1280, 800, false], [1024, 768, false],
  [912, 670, false], [861, 700, false], [860, 700, false], [768, 1024, true],
  [600, 900, false], [540, 720, false], [430, 932, true], [390, 844, true],
  [375, 667, true], [360, 740, false], [320, 568, false],
  [844, 390, false], [667, 375, false],
];
const shotAt = new Set(['860x700', '768x1024', '600x900', '844x390', '667x375', '1024x768', '320x568']);

const port = 9550 + (process.pid % 200);
const chrome = await launchChrome({ port, width: 1440, height: 900 });
try {
  const cdp = await openCDP(port);
  const page = await createPage(cdp, { width: 1440, height: 900, mobile: false });
  const rows = [];
  for (const [w, h, mob] of viewports) {
    await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: mob, screenWidth: w, screenHeight: h });
    if (mob) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    else await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.goto(url + '?v=' + Date.now(), { settle: 1400 });
    await sleep(1700);
    const info = await page.evaluate(`(() => {
      const $ = (s) => document.querySelector(s), h = document.documentElement;
      const hero = $('#home'), copy = $('.hero__copy'), label = $('.hero__label'), title = $('.hero__title'), intro = $('.hero__intro'), btns = $('.hero__btns'), port = $('.hero__portrait'), giant = $('.hero__giant--back'), stats = $('.hero-stats');
      const R = (el) => { const b = el.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top + scrollY), b: Math.round(b.bottom + scrollY), w: Math.round(b.width), h: Math.round(b.height) }; };
      const cr = R(copy), pr = R(port), gr = R(giant), lr = R(label), tr = R(title), br = R(btns), sr = R(stats);
      // label overlap with portrait when both are on the same horizontal band
      const labHitsPortrait = !(lr.r <= pr.l || lr.l >= pr.r || lr.b <= pr.t || lr.t >= pr.b);
      // buttons horizontal overflow?
      const btnOut = br.r > h.clientWidth + 1 || br.l < -1;
      const titleOut = tr.r > h.clientWidth + 1 || tr.l < -1;
      // contrast band: is copy top below the shade midpoint? just record ratios
      return {
        cw: h.clientWidth, sw: h.scrollWidth, sh: h.scrollHeight,
        pin: getComputedStyle($('.hero__pin')).position,
        heroH: hero.offsetHeight, stageH: $('.hero__stage').offsetHeight,
        copy: [cr.t, cr.b, cr.w, cr.h], copyCols: getComputedStyle(copy).flexDirection,
        giant: [gr.t, gr.b, gr.l, gr.r], giantFS: getComputedStyle(giant).fontSize,
        portrait: [pr.l, pr.r, pr.t, pr.b, pr.w, pr.h], portraitW: getComputedStyle(port).width,
        label: [lr.t, lr.b, lr.l, lr.r], labHitsPortrait, title: [tr.t, tr.b, tr.l, tr.r], titleOut, btnOut,
        titleFS: getComputedStyle(title).fontSize, statsTop: sr.t,
        pVar: hero.style.getPropertyValue('--p') || null,
        btns: [...document.querySelectorAll('.hero__btns .btn')].map(b => { const q = b.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.right), Math.round(q.top + scrollY)]; }),
      };
    })()`);
    // scroll to bottom, check overflow at 25/50/75/100%
    const over = await page.evaluate(`(async () => {
      const h = document.documentElement; const bad = [];
      const prev = h.style.scrollBehavior; h.style.scrollBehavior = 'auto';
      for (const f of [0.25, 0.5, 0.75, 1]) { window.scrollTo(0, Math.round((h.scrollHeight - innerHeight) * f)); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); if (h.scrollWidth > h.clientWidth) bad.push([f, h.scrollWidth]); }
      h.style.scrollBehavior = prev; window.scrollTo(0, 0);
      return bad;
    })()`);
    rows.push({ vp: `${w}x${h}`, mob, cw: info.cw, sw: info.sw, over, pin: info.pin, heroH: info.heroH, stageH: info.stageH, giant: info.giant.slice(0, 2), gFS: info.giantFS, portrait: info.portrait.slice(0, 4), pW: info.portraitW, copy: info.copy.slice(0, 2), dir: info.copyCols, labelHit: info.labHitsPortrait, titleOut: info.titleOut, btnOut: info.btnOut, tFS: info.titleFS, btns: info.btns.length });
    if (shots && shotAt.has(`${w}x${h}`)) {
      await page.evaluate(`window.scrollTo(0, 0)`);
      await sleep(250);
      await page.screenshot(join(outDir, `sweep-${w}x${h}-top.png`));
      if (info.pin === 'relative') {
        const y = Math.round(info.copy[0] - 10);
        await page.evaluate(`(() => { const h = document.documentElement; h.style.scrollBehavior = 'auto'; window.scrollTo(0, ${y}); h.style.scrollBehavior = ''; })()`);
        await sleep(1700);
        await page.screenshot(join(outDir, `sweep-${w}x${h}-copy.png`));
      }
    }
    console.log(JSON.stringify(rows[rows.length - 1]));
  }
  cdp.close();
} finally {
  await chrome.close();
}
