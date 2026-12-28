// Capture hero button hover states (magnetic pull + cursor bubble fill) via headless Chrome.
// Usage: node scripts/hover-shot.mjs --out <dir>
import { join } from 'node:path';
import { launchChrome, openCDP, createPage, sleep } from './_cdp.mjs';

const args = process.argv.slice(2);
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : '.';
const port = 9700 + (process.pid % 200);
const chrome = await launchChrome({ port, width: 1440, height: 900 });
try {
  const cdp = await openCDP(port);
  const page = await createPage(cdp, { width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:5173/?v=' + Date.now(), { settle: 1700 });
  await sleep(1600);

  const rects = await page.evaluate(`(() => {
    const pick = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; };
    return { lime: pick('.hero__btns .btn[href="#work"]'), ghost: pick('.hero__btns .btn[href="#contact"]') };
  })()`);

  const hoverAndShoot = async (name, box, fx, fy, waitMs) => {
    const x = Math.round(box.l + box.w * fx);
    const y = Math.round(box.t + box.h * fy);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - 3, y, pointerType: 'mouse' });
    await sleep(40);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    await sleep(waitMs);
    const state = await page.evaluate(`(() => {
      const hovered = document.querySelector('.hero__btns .btn:hover');
      if (!hovered) return { hovered: false };
      const b = getComputedStyle(hovered, '::before');
      return { hovered: true, label: hovered.textContent.trim(), mx: hovered.style.getPropertyValue('--mx'), my: hovered.style.getPropertyValue('--my'), tf: hovered.style.transform, beforeTf: b.transform, beforeBg: b.backgroundColor, color: getComputedStyle(hovered).color, cursor: document.querySelector('#cursor').className };
    })()`);
    console.log(name, JSON.stringify(state));
    await page.screenshot(join(outDir, name + '.png'));
  };

  await hoverAndShoot('hover-lime-mid', rects.lime, 0.02, 0.5, 140);
  await hoverAndShoot('hover-lime-done', rects.lime, 0.02, 0.5, 750);
  await hoverAndShoot('hover-ghost-mid', rects.ghost, 0.02, 0.5, 140);
  await hoverAndShoot('hover-ghost-done', rects.ghost, 0.02, 0.5, 750);

  console.log('errors', JSON.stringify(page.events.errors));
  cdp.close();
} finally {
  await chrome.close();
}
