// Quick performance probe: LCP, CLS, resource weight and navigation timings via CDP.
import { launchChrome, openCDP, createPage, sleep } from './_cdp.mjs';

const url = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://127.0.0.1:5173/';
const port = 9600 + (process.pid % 200);
const chrome = await launchChrome({ port, width: 1440, height: 900 });
try {
  const cdp = await openCDP(port);
  const page = await createPage(cdp, { width: 1440, height: 900 });
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__perf = { lcp: 0, lcpEl: '', cls: 0, shifts: [], fcp: 0 };
      try {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__perf.lcp = e.startTime; window.__perf.lcpEl = e.element ? (e.element.tagName + '.' + (e.element.className || '').toString().split(' ')[0]) : e.url || ''; } }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (!e.hadRecentInput) { window.__perf.cls += e.value; window.__perf.shifts.push({ v: +e.value.toFixed(4), t: Math.round(e.startTime) }); } } }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime; } }).observe({ type: 'paint', buffered: true });
      } catch (e) {}
    })();`,
  });
  await page.goto(url + '?v=perf' + Date.now(), { settle: 500 });
  await sleep(4000);
  const out = await page.evaluate(`(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource').map(r => ({ name: r.name.split('/').slice(-2).join('/'), type: r.initiatorType, kb: +(r.transferSize / 1024).toFixed(1), ms: Math.round(r.duration), bytes: r.transferSize }));
    const byType = {}; res.forEach(r => { byType[r.type] = (byType[r.type] || 0) + r.bytes; });
    Object.keys(byType).forEach(k => { byType[k] = +(byType[k] / 1024).toFixed(1); });
    const bytes = res.reduce((a, r) => a + r.bytes, 0) + (nav ? nav.transferSize : 0);
    const f = window.__perf;
    let mem = null; try { mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null; } catch {}
    return {
      perf: { fcp: Math.round(f.fcp), lcp: Math.round(f.lcp), lcpEl: f.lcpEl, cls: +f.cls.toFixed(4), shifts: f.shifts.slice(0, 6) },
      nav: { ttfb: Math.round(nav.responseStart), domContentLoaded: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd), transferKB: +(nav.transferSize / 1024).toFixed(1) },
      totalKB: +(bytes / 1024).toFixed(1), requests: res.length + 1,
      byType: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, +(v / 1024).toFixed(1)])),
      heaviest: res.sort((a, b) => b.kb - a.kb).slice(0, 8),
      jsHeapMB: mem,
      preloaderGone: !document.querySelector('#preloader'),
    };
  })()`);
  console.log(JSON.stringify(out, null, 1));
  if (page.events.errors.length) console.log('ERRORS', page.events.errors);
  cdp.close();
} finally { await chrome.close(); }
