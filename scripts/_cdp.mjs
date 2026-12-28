// Zero-dependency Chrome DevTools Protocol helper (Node 24: global WebSocket + fetch).
// Authoring/verification only — not shipped with the site.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchChrome({ port = 9333, width = 1280, height = 800 } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'fh-cdp-'));
  const proc = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--force-device-scale-factor=1',
    '--allow-file-access-from-files',
    'about:blank',
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) { version = await r.json(); break; }
    } catch { /* not up yet */ }
    await sleep(100);
  }
  if (!version) { try { proc.kill(); } catch {} throw new Error('Chrome did not start'); }
  return {
    proc, profile, port,
    close: async () => { try { proc.kill(); } catch {} await sleep(300); try { rmSync(profile, { recursive: true, force: true }); } catch {} },
  };
}

export async function openCDP(port = 9333) {
  const r = await fetch(`http://127.0.0.1:${port}/json/version`);
  const { webSocketDebuggerUrl } = await r.json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data || ''}`)); else resolve(msg.result);
    } else if (msg.method) {
      const key = msg.sessionId ? `${msg.sessionId}:${msg.method}` : msg.method;
      const list = listeners.get(key);
      if (list) list.slice().forEach((fn) => fn(msg.params));
      const any = listeners.get('*');
      if (any) any.slice().forEach((fn) => fn(msg));
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const on = (key, fn) => {
    if (!listeners.has(key)) listeners.set(key, []);
    listeners.get(key).push(fn);
    return () => { const l = listeners.get(key); const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); };
  };
  const once = (key, timeout = 30000) => new Promise((resolve, reject) => {
    const off = on(key, (params) => { clearTimeout(t); off(); resolve(params); });
    const t = setTimeout(() => { off(); reject(new Error(`timeout waiting for ${key}`)); }, timeout);
  });
  return { send, on, once, close: () => { try { ws.close(); } catch {} } };
}

export async function createPage(cdp, { width = 1280, height = 800, mobile = false, deviceScaleFactor = 1, reducedMotion = false } = {}) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params = {}) => cdp.send(method, params, sessionId);
  const events = { console: [], errors: [], logs: [], badResponses: [], failedRequests: [] };
  cdp.on(`${sessionId}:Runtime.consoleAPICalled`, (p) => {
    events.console.push({ type: p.type, text: p.args.map((a) => a.value ?? a.description ?? a.type).join(' ') });
  });
  cdp.on(`${sessionId}:Runtime.exceptionThrown`, (p) => {
    events.errors.push({ text: p.exceptionDetails.exception?.description || p.exceptionDetails.text, line: p.exceptionDetails.lineNumber, col: p.exceptionDetails.columnNumber });
  });
  cdp.on(`${sessionId}:Log.entryAdded`, (p) => {
    if (p.entry.level === 'error' || p.entry.level === 'warning') events.logs.push({ level: p.entry.level, text: p.entry.text, url: p.entry.url });
  });
  cdp.on(`${sessionId}:Network.responseReceived`, (p) => {
    if (p.response.status >= 400) events.badResponses.push({ status: p.response.status, url: p.response.url });
  });
  cdp.on(`${sessionId}:Network.loadingFailed`, (p) => {
    if (!p.canceled) events.failedRequests.push({ error: p.errorText, type: p.type });
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  if (reducedMotion) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  }
  await send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor, mobile,
    screenWidth: width, screenHeight: height,
    screenOrientation: mobile ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 },
  });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

  const evaluate = async (expression, { awaitPromise = true, returnByValue = true } = {}) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue });
    if (res.exceptionDetails) {
      throw new Error('eval failed: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result.value;
  };
  const goto = async (url, { waitPreloader = true, settle = 600 } = {}) => {
    const loaded = cdp.once(`${sessionId}:Page.loadEventFired`, 30000);
    await send('Page.navigate', { url });
    await loaded;
    await sleep(150);
    if (waitPreloader) {
      for (let i = 0; i < 100; i++) {
        const gone = await evaluate(`!document.querySelector('#preloader')`);
        if (gone) break;
        await sleep(100);
      }
    }
    await evaluate(`document.fonts ? document.fonts.ready.then(() => true) : true`);
    await sleep(settle);
  };
  const screenshot = async (outPath, { fullPage = false, format = 'png', quality, clip } = {}) => {
    const params = { format, captureBeyondViewport: fullPage };
    if (format === 'jpeg') params.quality = quality ?? 80;
    if (fullPage) {
      const m = await send('Page.getLayoutMetrics');
      const cs = m.cssContentSize || m.contentSize;
      params.clip = { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.ceil(cs.height), scale: 1 };
    } else if (clip) {
      params.clip = { ...clip, scale: 1 };
    }
    const { data } = await send('Page.captureScreenshot', params);
    const fs = await import('node:fs');
    fs.mkdirSync((await import('node:path')).dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    return outPath;
  };
  const waitFrames = async (n = 2) => {
    await evaluate(`new Promise((resolve) => { let i = 0; const step = () => { if (++i >= ${n}) resolve(true); else requestAnimationFrame(step); }; requestAnimationFrame(step); })`);
  };
  const scrollToY = async (y) => {
    await evaluate(`(() => { const h = document.documentElement; const prev = h.style.scrollBehavior; h.style.scrollBehavior = 'auto'; window.scrollTo(0, ${JSON.stringify(y)}); h.style.scrollBehavior = prev; return window.scrollY; })()`);
    await waitFrames(3);
  };
  return { send, evaluate, goto, screenshot, waitFrames, scrollToY, events, sessionId, targetId };
}
