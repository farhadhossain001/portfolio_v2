// Deterministic visual QA of the loading screen: re-injects the preloader after load,
// seeks its CSS animations/transitions to fixed times and screenshots each state.
// Usage: node scripts/loader-frames.mjs --w 1440 --h 900 --prefix F1440 --out <dir> [--mobile]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchChrome, openCDP, createPage, sleep } from './_cdp.mjs';

const args = process.argv.slice(2);
const arg = (name, def) => { const i = args.indexOf(`--${name}`); return i < 0 ? def : args[i + 1]; };
const w = Number(arg('w', 1440)), h = Number(arg('h', 900));
const outDir = String(arg('out', '.'));
const prefix = String(arg('prefix', `F${w}`));
const mobile = args.includes('--mobile');
mkdirSync(outDir, { recursive: true });
const url = 'http://127.0.0.1:5173/?v=' + Date.now();

const port = 9760 + (process.pid % 100);
const chrome = await launchChrome({ port, width: w, height: h });
try {
  const cdp = await openCDP(port);
  const page = await createPage(cdp, { width: w, height: h, mobile });
  // capture the live preloader markup before it removes itself
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `document.addEventListener('DOMContentLoaded', () => { const p = document.querySelector('#preloader'); if (p) window.__plHTML = p.outerHTML; });`,
  });
  await page.goto(url, { waitPreloader: true, settle: 200 });
  const plHTML = await page.evaluate(`window.__plHTML || ''`);
  if (!plHTML) throw new Error('preloader markup was not captured');
  console.log('captured', plHTML.length, 'chars; frames dir', outDir);

  const states = [
    { name: 'a-rise', load: 0.2, t: 330, done: false },
    { name: 'b-scan', load: 0.62, t: 700, done: false },
    { name: 'c-full', load: 1, t: 1500, done: false, full: true },
    { name: 'd-exit', load: 1, t: 230, done: true, full: true },
    { name: 'e-curtain', load: 1, t: 760, done: true, full: true },
    { name: 'f-lift', load: 1, t: 1120, done: true, full: true },
  ];
  for (const st of states) {
    await page.evaluate(`(() => {
      const old = document.querySelector('#dbgpl'); if (old) old.remove();
      const wrap = document.createElement('div'); wrap.innerHTML = ${JSON.stringify(plHTML)};
      const pl = wrap.firstElementChild; pl.id = 'dbgpl';
      pl.style.setProperty('--load', '${st.load}');
      document.body.appendChild(pl);
      // freeze entrance state
      pl.getAnimations({ subtree: true }).forEach(a => { a.pause(); a.currentTime = ${st.t}; });
      if (${st.full}) pl.classList.add('is-full');
      if (${st.done}) {
        void pl.offsetWidth;
        pl.classList.add('is-done');
        pl.getAnimations({ subtree: true }).forEach(a => { a.pause(); a.currentTime = ${st.t}; });
      }
      return true;
    })()`);
    await sleep(120);
    await page.evaluate(`(() => { document.querySelector('#dbgpl').getAnimations({ subtree: true }).forEach(a => { a.pause(); a.currentTime = ${st.t}; }); return true; })()`);
    await sleep(60);
    await page.screenshot(join(outDir, `${prefix}-${st.name}.png`));
    console.log('shot', st.name);
  }
  await page.evaluate(`document.querySelector('#dbgpl')?.remove()`);
  cdp.close();
} finally {
  await chrome.close();
}
