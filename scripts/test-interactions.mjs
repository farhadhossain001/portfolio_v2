// End-to-end interaction checks against the local preview site (headless Chrome via CDP).
// Authoring/verification only — not shipped with the site.
import { launchChrome, openCDP, createPage, sleep } from './_cdp.mjs';

const URL = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://127.0.0.1:5173/';
const port = 9400 + (process.pid % 300);
const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

async function instantScroll(page, y) {
  await page.evaluate(`(() => { window.scrollTo({ top: ${JSON.stringify(y)}, left: 0, behavior: 'instant' }); return window.scrollY; })()`);
  await page.waitFrames(3);
  await sleep(120);
}
async function scrollToSel(page, sel, extra = 0) {
  await page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); const y = el.getBoundingClientRect().top + window.scrollY + (${extra}); window.scrollTo({ top: Math.round(y), left: 0, behavior: 'instant' }); return window.scrollY; })()`);
  await page.waitFrames(3);
  await sleep(150);
}

const chrome = await launchChrome({ port, width: 1440, height: 900 });
try {
  const cdp = await openCDP(port);

  /* ============================ DESKTOP 1440×900 ============================ */
  {
    const page = await createPage(cdp, { width: 1440, height: 900 });
    await page.goto(URL, { settle: 600 });
    await sleep(1900); // let the staggered hero entrance finish

    // --- document / SEO / assets ---
    const doc = await page.evaluate(`(() => {
      const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
      const imgs = $$('img').map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0, alt: i.getAttribute('alt') }));
      const anchors = $$('a').map(a => a.getAttribute('href') || '');
      const brokenAnchors = $$('a[href^="#"]').map(a => a.getAttribute('href')).filter(h => h.length > 1 && !document.querySelector(h));
      const blank = $$('a[target="_blank"]').filter(a => !/noopener/.test(a.rel || '')).length;
      let ld = null; try { ld = JSON.parse($('script[type="application/ld+json"]')?.textContent || 'null'); } catch { ld = 'parse-error'; }
      const unnamed = $$('a, button').filter(el => !((el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').trim())).map(el => el.outerHTML.slice(0, 80));
      const noAlt = $$('img').filter(i => !i.hasAttribute('alt')).map(i => i.getAttribute('src'));
      return {
        title: document.title, desc: $('meta[name="description"]')?.content?.length,
        h1: $$('h1').length, h1Text: $('h1')?.getAttribute('aria-label') || $('h1')?.textContent?.trim().replace(/\\s+/g, ' '),
        imgs, badImgs: imgs.filter(i => !i.ok), brokenAnchors, blank, ldType: ld && ld['@type'], ldName: ld && ld.name,
        unnamed, noAlt, hashCount: anchors.filter(h => h === '#').length,
        hasMobileMenuInert: $('#menu')?.hasAttribute('inert'),
      };
    })()`);
    check('Desktop: title + meta + JSON-LD', doc.title.includes('Farhad Hossain') && doc.desc > 60 && doc.ldType === 'Person' && doc.ldName === 'Farhad Hossain', `${doc.title} | desc ${doc.desc} | ld ${doc.ldType}`);
    check('Desktop: exactly one H1', doc.h1 === 1, `${doc.h1} — ${doc.h1Text}`);
    check('Desktop: all in-page anchors resolve', doc.brokenAnchors.length === 0 && doc.hashCount === 0, `broken: ${JSON.stringify(doc.brokenAnchors)}; dead #: ${doc.hashCount}`);
    check('Desktop: external targets are noopener', doc.blank === 0, `${doc.blank} missing rel`);
    check('Desktop: controls have accessible names', doc.unnamed.length === 0, JSON.stringify(doc.unnamed));
    check('Desktop: images all have alt attributes', doc.noAlt.length === 0, JSON.stringify(doc.noAlt));
    check('Desktop: hover-capable cursor active', await page.evaluate(`document.documentElement.classList.contains('has-cursor')`));

    // --- hero entrance state ---
    const heroInit = await page.evaluate(`(() => {
      const $ = (s) => document.querySelector(s), hero = $('#home');
      const cs = (s) => getComputedStyle($(s));
      return { cls: hero.className, ready: hero.classList.contains('is-ready'), p: hero.style.getPropertyValue('--p'),
        stageH: $('.hero__stage').offsetHeight, heroH: hero.offsetHeight,
        labelOp: +cs('.hero__label').opacity, introOp: +cs('.hero__intro').opacity, btnsOp: +cs('.hero__btns').opacity, statusOp: +cs('.hero__status').opacity,
        titleIn: $('.hero__title').classList.contains('is-in'),
        preloader: !!$('#preloader'),
        portraitImg: $('.hero__portrait img').getAttribute('src'),
      };
    })()`);
    check('Hero: entrance completed after preloader', heroInit.ready && heroInit.labelOp > 0.99 && heroInit.introOp > 0.99 && heroInit.btnsOp > 0.99 && heroInit.statusOp > 0.99 && !heroInit.preloader, JSON.stringify(heroInit));
    check('Hero: reveals title lines', heroInit.titleIn);
    check('Hero: cutout image in use', heroInit.portraitImg === 'assets/hero-cutout.webp');
    check('Hero: pinned stage taller than viewport', heroInit.heroH - heroInit.stageH > 500, `hero ${heroInit.heroH} stage ${heroInit.stageH}`);

    // --- hero buttons: shared .btn design + magnetic pull + cursor-origin bubble fill + bubble cursor ---
    const btnInit = await page.evaluate(`(() => { const $ = (s) => document.querySelector(s); const b = $('.hero__btns .btn[href="#work"]'); const g = $('.hero__btns .btn[href="#contact"]'); const r = b.getBoundingClientRect(); return { cls: b.className, gCls: g.className, hbtn: document.querySelectorAll('.hbtn').length, x: Math.round(r.left + r.width * 0.28), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), ih: Math.round(r.height), gx: Math.round(g.getBoundingClientRect().left), gw: Math.round(g.getBoundingClientRect().width), sameRow: Math.abs(r.top - g.getBoundingClientRect().top) < 2, lw: Math.round(r.left) }; })()`);
    check('Hero buttons: restored shared .btn pill design, both on one row', /btn btn--lime/.test(btnInit.cls) && /btn btn--ghost/.test(btnInit.gCls) && btnInit.hbtn === 0 && btnInit.sameRow, JSON.stringify(btnInit));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: btnInit.x, y: btnInit.y, pointerType: 'mouse' });
    await sleep(80);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: btnInit.x + 10, y: btnInit.y + 3, pointerType: 'mouse' });
    await sleep(420);
    const hover = await page.evaluate(`(() => { const $ = (s) => document.querySelector(s); const b = $('.hero__btns .btn[href="#work"]'); const before = getComputedStyle(b, '::before'); return { mx: b.style.getPropertyValue('--mx'), my: b.style.getPropertyValue('--my'), tf: b.style.transform, beforeTf: before.transform, beforeBg: before.backgroundColor, beforeRadius: before.borderRadius, cursorLink: $('#cursor').classList.contains('is-link') }; })()`);
    const matrixScale = hover.beforeTf.startsWith('matrix(') ? parseFloat(hover.beforeTf.slice(7)) : 0;
    check('Hero buttons: magnetic pull follows cursor', /translate3d\([^0]/.test(hover.tf), hover.tf);
    check('Hero buttons: bubble fill grows from pointer position', parseFloat(hover.mx) > 0 && parseFloat(hover.my) > 0 && matrixScale > 0.35 && hover.beforeRadius === '50%', `origin ${hover.mx},${hover.my} | scale ${matrixScale.toFixed(2)} | bg ${hover.beforeBg}`);
    check('Hero buttons: bubble cursor reacts on hover', hover.cursorLink);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 4, y: 500, pointerType: 'mouse' });
    await sleep(120);

    // --- hero pin scroll progress ---
    const pinSamples = [];
    for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
      await page.evaluate(`(() => { const hero = document.querySelector('#home'); const top = hero.getBoundingClientRect().top + scrollY; const range = hero.offsetHeight - innerHeight; scrollTo({ top: Math.round(top + range * ${frac}), left: 0, behavior: 'instant' }); })()`);
      await page.waitFrames(4);
      await sleep(80);
      pinSamples.push(await page.evaluate(`(() => { const $ = (s) => document.querySelector(s); const hero = $('#home'); return { p: +hero.style.getPropertyValue('--p'), past: hero.classList.contains('is-past'), portraitT: getComputedStyle(document.querySelector('.hero__portrait')).transform, frontOp: +getComputedStyle(document.querySelector('.hero__giant--front')).opacity, copyOp: +getComputedStyle(document.querySelector('.hero__copy')).opacity, backOp: +getComputedStyle(document.querySelector('.hero__giant--back')).opacity, backW: document.querySelector('.hero__giant--back').getBoundingClientRect().width, pinTop: Math.round(document.querySelector('.hero__pin').getBoundingClientRect().top), filter: getComputedStyle(document.querySelector('.hero__portrait img')).filter }; })()`));
    }
    const satOf = (s) => parseFloat((s.filter.match(/saturate\(([\d.]+)\)/) || [])[1]);
    const sats = pinSamples.map(satOf);
    check('Hero pin: --p tracks scroll 0→1', pinSamples.map((s) => s.p).join(',') === '0,0.25,0.5,0.75,1', JSON.stringify(pinSamples.map((s) => s.p)));
    check('Hero pin: sticky stage stays at viewport top', pinSamples.every((s) => Math.abs(s.pinTop) <= 1), JSON.stringify(pinSamples.map((s) => s.pinTop)));
    check('Hero pin: front letters fade while copy fades early', pinSamples[0].frontOp === 1 && pinSamples[2].frontOp < 0.3 && pinSamples[3].frontOp === 0 && pinSamples[0].copyOp === 1 && pinSamples[2].copyOp === 0, `front ${pinSamples.map((s) => s.frontOp.toFixed(2))} copy ${pinSamples.map((s) => s.copyOp.toFixed(2))}`);
    check('Hero pin: back word widens + dims, portrait rises/scales', pinSamples[4].backW > pinSamples[0].backW + 50 && pinSamples[4].backOp < pinSamples[0].backOp && pinSamples[4].portraitT !== pinSamples[0].portraitT && pinSamples[4].past, `w ${pinSamples[0].backW.toFixed(0)}→${pinSamples[4].backW.toFixed(0)}, op ${pinSamples[0].backOp.toFixed(2)}→${pinSamples[4].backOp.toFixed(2)}`);
    check('Hero pin: copy not clickable once past', await page.evaluate(`getComputedStyle(document.querySelector('.hero__copy')).pointerEvents === 'none'`));
    check('Hero pin: portrait saturation climbs with scroll to the true-colour image at p=1', Math.abs(sats[0] - 0.2) < 0.001 && sats[0] < sats[1] && sats[1] < sats[2] && sats[2] < sats[3] && sats[3] < sats[4] && Math.abs(sats[4] - 1) < 0.001 && /contrast\(1\) brightness\(1\)/.test(pinSamples[4].filter), `${sats.join(' → ')} | p=1 filter: ${pinSamples[4].filter.slice(0, 62)}`);
    // scroll back to the top: portrait sinks and desaturates again
    await page.evaluate(`window.scrollTo({ top: 0, left: 0, behavior: 'instant' })`);
    await page.waitFrames(5);
    await sleep(120);
    const backTop = await page.evaluate(`(() => ({ y: Math.round(scrollY), p: +document.querySelector('#home').style.getPropertyValue('--p'), filter: getComputedStyle(document.querySelector('.hero__portrait img')).filter, tf: getComputedStyle(document.querySelector('.hero__portrait')).transform }))()`);
    check('Hero pin: scrolling back down desaturates the portrait again', backTop.p === 0 && /saturate\(0\.2\)/.test(backTop.filter) && /contrast\(1\.07\)/.test(backTop.filter) && backTop.tf === pinSamples[0].portraitT, `y ${backTop.y} p ${backTop.p} | ${backTop.filter.slice(0, 60)}`);

    // --- stat counters ---
    await scrollToSel(page, '.hero-stats', -80);
    await sleep(2100);
    const stats = await page.evaluate(`[...document.querySelectorAll('.stat__num')].map(el => el.textContent.trim())`);
    check('Stats: counters finish at final values', JSON.stringify(stats) === JSON.stringify(['3+', '50+', '100%', '24/7']), JSON.stringify(stats));

    // --- skill meters (scroll the later group into view so every meter is observed) ---
    await scrollToSel(page, '#skills', -80);
    await sleep(600);
    await scrollToSel(page, '.meter-list:last-of-type', -260);
    await sleep(1900);
    const meters = await page.evaluate(`[...document.querySelectorAll('.meter')].map(m => ({ v: m.style.getPropertyValue('--v'), val: m.querySelector('.meter__val')?.textContent, data: m.dataset.value, in: m.classList.contains('is-in') }))`);
    check('Skills: meter values match data-value', meters.length >= 8 && meters.every((m) => m.in && m.val === m.data + '%' && Math.abs(parseFloat(m.v) - m.data / 100) < 0.01), JSON.stringify(meters.map((m) => m.val)));

    // --- nav scrollspy + hide/show ---
    await scrollToSel(page, '#work', -80);
    await sleep(400);
    const spy1 = await page.evaluate(`(() => { const a = document.querySelector('.nav__link.is-active'); return { href: a?.getAttribute('href'), navHidden: document.querySelector('#nav').classList.contains('is-hidden') }; })()`);
    check('Nav: scrollspy marks Work', spy1.href === '#work', JSON.stringify(spy1));
    await instantScroll(page, 2000);
    await sleep(350);
    const navUpVisible = await page.evaluate(`!document.querySelector('#nav').classList.contains('is-hidden')`);
    await instantScroll(page, 3000);
    await sleep(350);
    const navDownHidden = await page.evaluate(`document.querySelector('#nav').classList.contains('is-hidden')`);
    await instantScroll(page, 2700);
    await sleep(350);
    const navBackVisible = await page.evaluate(`!document.querySelector('#nav').classList.contains('is-hidden')`);
    check('Nav: hides on scroll down, returns on scroll up', navUpVisible && navDownHidden && navBackVisible, `upVisible=${navUpVisible}, downHidden=${navDownHidden}, backVisible=${navBackVisible}`);

    // --- work filters ---
    await scrollToSel(page, '#work', -80);
    await sleep(500);
    await page.evaluate(`document.querySelector('.filter[data-filter="web"]').click()`);
    await sleep(600);
    const f1 = await page.evaluate(`(() => { const cards = [...document.querySelectorAll('#workGrid .project')]; return { visible: cards.filter(c => !c.hidden).map(c => c.dataset.cat), selected: document.querySelector('.filter.is-active')?.dataset.filter, aria: [...document.querySelectorAll('.filter')].map(b => b.getAttribute('aria-selected')).join(',') }; })()`);
    check('Filters: Web app shows only web projects', f1.visible.length === 2 && f1.visible.every((c) => c === 'web') && f1.selected === 'web' && f1.aria === 'false,true,false,false,false', JSON.stringify(f1));
    await page.evaluate(`document.querySelector('.filter[data-filter="ecommerce"]').click()`);
    await sleep(600);
    const f2 = await page.evaluate(`[...document.querySelectorAll('#workGrid .project')].filter(c => !c.hidden).map(c => c.dataset.cat)`);
    check('Filters: E-commerce shows only ecommerce projects', f2.length === 2 && f2.every((c) => c === 'ecommerce'), JSON.stringify(f2));
    await page.evaluate(`document.querySelector('.filter[data-filter="all"]').click()`);
    await sleep(600);
    const f3 = await page.evaluate(`[...document.querySelectorAll('#workGrid .project')].filter(c => !c.hidden).length`);
    check('Filters: All restores 6 projects', f3 === 6, String(f3));

    // --- contact form ---
    await scrollToSel(page, '#contact', -80);
    await sleep(500);
    await page.evaluate(`document.querySelector('#contactForm').requestSubmit()`);
    await sleep(250);
    const cfInvalid = await page.evaluate(`(() => ({ errs: [...document.querySelectorAll('.field.is-error')].length, focus: document.activeElement?.id, nameErr: document.querySelector('#cfNameErr').textContent, ariaInvalid: document.querySelector('#cfName').getAttribute('aria-invalid'), sentHidden: document.querySelector('#contactSent').hidden }))()`);
    check('Contact: empty submit flags 3 fields and focuses name', cfInvalid.errs === 3 && cfInvalid.focus === 'cfName' && cfInvalid.nameErr.length > 0 && cfInvalid.ariaInvalid === 'true' && cfInvalid.sentHidden, JSON.stringify(cfInvalid));
    await page.evaluate(`(() => { const set = (id, v) => { const el = document.querySelector(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set('#cfName', 'Test Person'); set('#cfEmail', 'not-an-email'); set('#cfMsg', 'I need a fast portfolio site for my new studio launch.'); document.querySelector('#cfTopic').value = 'UI/UX design'; })()`);
    await page.evaluate(`document.querySelector('#contactForm').requestSubmit()`);
    await sleep(250);
    const cfBadEmail = await page.evaluate(`(() => ({ errs: [...document.querySelectorAll('.field.is-error')].map(f => f.querySelector('input,textarea')?.id), focus: document.activeElement?.id, emailErr: document.querySelector('#cfEmailErr').textContent, sentHidden: document.querySelector('#contactSent').hidden }))()`);
    check('Contact: invalid email is rejected and focused', cfBadEmail.errs.length === 1 && cfBadEmail.errs[0] === 'cfEmail' && cfBadEmail.focus === 'cfEmail' && cfBadEmail.sentHidden, JSON.stringify(cfBadEmail));
    await page.evaluate(`(() => { const el = document.querySelector('#cfEmail'); el.value = 'test@example.com'; el.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#contactForm').requestSubmit(); })()`);
    await sleep(500);
    const cfValid = await page.evaluate(`(() => ({ formHidden: document.querySelector('#contactForm').hidden, sentHidden: document.querySelector('#contactSent').hidden, preview: document.querySelector('#contactPreview').textContent, href: document.querySelector('#contactMailto').getAttribute('href'), focus: document.activeElement?.id, toast: document.querySelector('#toast').textContent }))()`);
    check('Contact: valid submit shows prepared message + mailto', cfValid.formHidden && !cfValid.sentHidden && /Test Person/.test(cfValid.preview) && /UI\/UX design/.test(cfValid.preview) && cfValid.href.startsWith('mailto:hossainfarhad491@gmail.com?subject=') && cfValid.focus === 'contactSent', JSON.stringify({ ...cfValid, preview: cfValid.preview.slice(0, 80), href: cfValid.href.slice(0, 80) }));
    await page.evaluate(`document.querySelector('#contactCopy').click()`);
    await sleep(400);
    const toast1 = await page.evaluate(`(() => ({ text: document.querySelector('#toast').textContent, vis: document.querySelector('#toast').classList.contains('is-visible') }))()`);
    check('Contact: copy button shows toast', toast1.vis && /copied|Could not copy/i.test(toast1.text), JSON.stringify(toast1));
    await page.evaluate(`document.querySelector('#contactEdit').click()`);
    await sleep(200);
    const cfEdit = await page.evaluate(`({ formHidden: document.querySelector('#contactForm').hidden, sentHidden: document.querySelector('#contactSent').hidden, focus: document.activeElement?.id })`);
    check('Contact: edit restores form with values and focus', !cfEdit.formHidden && cfEdit.sentHidden && cfEdit.focus === 'cfName', JSON.stringify(cfEdit));

    // --- clocks / year ---
    const clocks = await page.evaluate(`({ foot: document.querySelector('#footerClock').textContent, local: document.querySelector('#localTime').textContent, year: document.querySelector('#year').textContent })`);
    check('Clocks: Dhaka clock and year populated', /^\d{2}:\d{2}:\d{2}$/.test(clocks.foot) && /^\d{2}:\d{2}$/.test(clocks.local) && clocks.year === String(new Date().getFullYear()), JSON.stringify(clocks));

    // --- back to top + hero CTA anchors ---
    await instantScroll(page, 2200);
    await sleep(300);
    const tt = await page.evaluate(`({ vis: document.querySelector('#toTop').classList.contains('is-visible'), progress: document.querySelector('#progressBar').style.transform })`);
    check('Scroll UI: progress bar + back-to-top visible after scroll', tt.vis && /scaleX/.test(tt.progress), JSON.stringify(tt));
    await page.evaluate(`document.querySelector('#toTop').click()`);
    await sleep(1600);
    const topRes = await page.evaluate(`({ y: Math.round(scrollY), focus: document.activeElement?.className?.baseVal || document.activeElement?.className })`);
    check('Back to top: returns to 0 and focuses brand', topRes.y === 0 && /brand/.test(String(topRes.focus)), JSON.stringify(topRes));

    await instantScroll(page, 0);
    await page.evaluate(`document.querySelector('.hero__btns .btn[href="#work"]').click()`);
    await sleep(1700);
    const cta1 = await page.evaluate(`(() => { const el = document.querySelector('#work'); const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')); return { y: Math.round(scrollY), target: Math.round(el.getBoundingClientRect().top + scrollY - nav - 18), hash: location.hash }; })()`);
    check('Hero CTA: "View my work" scrolls to #work', Math.abs(cta1.y - cta1.target) < 12 && cta1.hash === '#work', JSON.stringify(cta1));
    await instantScroll(page, 0);
    await page.evaluate(`document.querySelector('.hero__btns .btn[href="#contact"]').click()`);
    await sleep(1900);
    const cta2 = await page.evaluate(`(() => { const el = document.querySelector('#contact'); const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')); return { y: Math.round(scrollY), target: Math.round(el.getBoundingClientRect().top + scrollY - nav - 18), hash: location.hash }; })()`);
    check('Hero CTA: "Start a project" scrolls to #contact', Math.abs(cta2.y - cta2.target) < 12 && cta2.hash === '#contact', JSON.stringify(cta2));

    // --- brand link returns home ---
    await page.evaluate(`document.querySelector('.brand').click()`);
    await sleep(1700);
    check('Brand: scrolls back to top', await page.evaluate(`Math.round(scrollY) === 0`));

    // --- lazy images: walk the whole page, then confirm every image decoded ---
    await page.evaluate(`(async () => {
      const h = document.documentElement; const prev = h.style.scrollBehavior; h.style.scrollBehavior = 'auto';
      const max = h.scrollHeight;
      for (let y = 0; y <= max; y += Math.round(innerHeight * 0.8)) { window.scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }
      window.scrollTo(0, max); await new Promise((r) => setTimeout(r, 400));
      h.style.scrollBehavior = prev;
    })()`);
    await sleep(900);
    const allImgs = await page.evaluate(`[...document.querySelectorAll('img')].map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 }))`);
    check('Images: every image decodes after full scroll', allImgs.every((i) => i.ok), JSON.stringify(allImgs.filter((i) => !i.ok)) + ` (${allImgs.length} total)`);

    // --- network / console health ---
    check('Desktop: no page errors', page.events.errors.length === 0, JSON.stringify(page.events.errors));
    check('Desktop: no console errors', page.events.console.filter((m) => m.type === 'error').length === 0, JSON.stringify(page.events.console.filter((m) => m.type === 'error')));
    check('Desktop: no failed network requests', page.events.badResponses.length === 0 && page.events.failedRequests.length === 0, JSON.stringify({ bad: page.events.badResponses, failed: page.events.failedRequests }));
    cdp.send('Target.closeTarget', { targetId: page.targetId }).catch(() => {});
  }

  /* ============================ MOBILE 390×844 ============================ */
  {
    const page = await createPage(cdp, { width: 390, height: 844, mobile: true });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `document.addEventListener('DOMContentLoaded', () => { const w = document.querySelector('.pl__word--last'), m = document.querySelector('.pl__meta'), p = document.querySelector('#preloader'); if (!p || !w) return; const r = w.getBoundingClientRect(), mr = m.getBoundingClientRect(); window.__plMobile = { wordW: Math.round(r.width), wordLeft: Math.round(r.left), wordRight: Math.round(r.right), wordFS: parseFloat(getComputedStyle(w).fontSize), metaLeft: Math.round(mr.left), metaRight: Math.round(mr.right), vw: innerWidth }; });` });
    await page.goto(URL, { settle: 600 });
    const plm = await page.evaluate(`window.__plMobile`);
    check('Mobile loader: name fills the width without clipping or colliding with the meta row', plm && plm.wordFS > 88 && plm.wordLeft >= 0 && plm.wordRight <= plm.vw && plm.wordW > 250 && plm.metaLeft > 60 && plm.metaRight <= plm.vw, JSON.stringify(plm));

    const mMetrics = await page.evaluate(`(() => {
      const $ = (s) => document.querySelector(s);
      const hero = $('#home'), stage = $('.hero__stage'), pin = $('.hero__pin');
      return {
        cw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth,
        heroH: hero.offsetHeight, stageH: stage.offsetHeight, pinPos: getComputedStyle(pin).position, pinTop: Math.round(pin.getBoundingClientRect().top),
        navLinksDisplay: getComputedStyle($('.nav__links')).display, burgerDisplay: getComputedStyle($('#burger')).display,
        hasP: hero.style.getPropertyValue('--p'),
      };
    })()`);
    check('Mobile: no horizontal overflow', mMetrics.cw === mMetrics.sw && mMetrics.cw === 390, `${mMetrics.cw}/${mMetrics.sw}`);
    check('Mobile: hero stage is sticky with 72svh of scroll runway', mMetrics.pinPos === 'sticky' && Math.abs(mMetrics.stageH - 844) <= 1 && Math.abs(mMetrics.heroH - mMetrics.stageH - 0.72 * 844) <= 2 && Math.abs(mMetrics.pinTop) <= 1 && mMetrics.hasP === '0.0000', JSON.stringify(mMetrics));

    // pinned scroll choreography on mobile: --p drives portrait (rise + scale + saturation), giant word, front letters + copy fade
    const mSamples = [];
    for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
      await page.evaluate(`(() => { const hero = document.querySelector('#home'); const top = hero.getBoundingClientRect().top + scrollY; const range = hero.offsetHeight - document.querySelector('.hero__pin').offsetHeight; scrollTo({ top: Math.round(top + range * ${frac}), left: 0, behavior: 'instant' }); })()`);
      await page.waitFrames(4);
      await sleep(90);
      mSamples.push(await page.evaluate(`(() => { const $ = (s) => document.querySelector(s); const hero = $('#home'); const r = (s) => { const b = $(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; }; return { p: +hero.style.getPropertyValue('--p'), past: hero.classList.contains('is-past'), gone: hero.classList.contains('is-copy-gone'), pinTop: Math.round($('.hero__pin').getBoundingClientRect().top), portraitT: getComputedStyle($('.hero__portrait')).transform, portrait: r('.hero__portrait'), giant: r('.hero__giant--back'), copy: r('.hero__copy'), frontOp: +getComputedStyle($('.hero__giant--front')).opacity, copyOp: +getComputedStyle($('.hero__copy')).opacity, copyPE: getComputedStyle($('.hero__copy')).pointerEvents, backOp: +getComputedStyle($('.hero__giant--back')).opacity, backW: $('.hero__giant--back').getBoundingClientRect().width, filter: getComputedStyle($('.hero__portrait img')).filter }; })()`));
    }
    const mSatOf = (s) => parseFloat((s.filter.match(/saturate\(([\d.]+)\)/) || [])[1]);
    const mSats = mSamples.map(mSatOf);
    check('Mobile hero scroll: --p tracks scroll 0→1', mSamples.map((s) => s.p).join(',') === '0,0.25,0.5,0.75,1', JSON.stringify(mSamples.map((s) => s.p)));
    check('Mobile hero scroll: sticky stage stays at viewport top throughout', mSamples.every((s) => Math.abs(s.pinTop) <= 1), JSON.stringify(mSamples.map((s) => s.pinTop)));
    check('Mobile hero scroll: portrait rises + scales and saturates to true colour', mSamples[0].portraitT !== mSamples[4].portraitT && mSamples[4].portrait[1] < mSamples[0].portrait[1] && Math.abs(mSats[0] - 0.2) < 0.001 && mSats[0] < mSats[1] && mSats[1] < mSats[2] && mSats[2] < mSats[3] && mSats[3] < mSats[4] && Math.abs(mSats[4] - 1) < 0.001 && /contrast\(1\) brightness\(1\)/.test(mSamples[4].filter), `${mSats.join(' → ')} | top ${mSamples[0].portrait[1]}→${mSamples[4].portrait[1]}`);
    check('Mobile hero scroll: back word widens + dims, front letters and copy fade out', mSamples[4].backW > mSamples[0].backW + 20 && mSamples[4].backOp < mSamples[0].backOp && mSamples[0].frontOp === 1 && mSamples[2].frontOp < 0.3 && mSamples[3].frontOp === 0 && mSamples[0].copyOp === 1 && mSamples[1].copyOp > 0 && mSamples[1].copyOp < 1 && mSamples[2].copyOp === 0 && mSamples[2].gone && mSamples[2].copyPE === 'none' && mSamples[4].past, `front ${mSamples.map((s) => s.frontOp.toFixed(2))} copy ${mSamples.map((s) => s.copyOp.toFixed(2))}`);
    const mTop = mSamples[0];
    check('Mobile hero: giant word, portrait and copy all fit in the first viewport', mTop.giant[1] >= 0 && mTop.portrait[1] > mTop.giant[1] && mTop.copy[1] + mTop.copy[3] <= 844 && mTop.portrait[0] >= 0 && mTop.portrait[0] + mTop.portrait[2] <= 390, JSON.stringify({ giant: mTop.giant, portrait: mTop.portrait, copy: mTop.copy }));
    const mBtns = await page.evaluate(`[...document.querySelectorAll('.hero__btns .btn')].map(b => { const q = b.getBoundingClientRect(); return { w: Math.round(q.width), top: Math.round(q.top), right: Math.round(q.right), clipped: b.scrollWidth > b.clientWidth + 1 }; })`);
    check('Mobile hero: both CTAs share one row inside the viewport without clipping', mBtns.length === 2 && Math.abs(mBtns[0].top - mBtns[1].top) <= 1 && mBtns[1].right <= 390 && mBtns[0].w > 150 && mBtns.every((b) => !b.clipped), JSON.stringify(mBtns));
    // scroll back to top: portrait returns to its desaturated resting pose (reversible)
    await instantScroll(page, 0);
    await sleep(160);
    const mBack = await page.evaluate(`(() => { const hero = document.querySelector('#home'); return { y: Math.round(scrollY), p: +hero.style.getPropertyValue('--p'), filter: getComputedStyle(document.querySelector('.hero__portrait img')).filter, tf: getComputedStyle(document.querySelector('.hero__portrait')).transform }; })()`);
    check('Mobile hero scroll: scrolling back up restores the desaturated resting pose', mBack.p === 0 && /saturate\(0\.2\)/.test(mBack.filter) && mBack.tf === mTop.portraitT, `p ${mBack.p} | ${mBack.filter.slice(0, 60)}`);
    // a real finger swipe (raw touch events) drives the same pinned choreography
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 620, id: 1 }] });
    for (let i = 1; i <= 12; i++) {
      await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 620 - i * 25, id: 1 }] });
      await sleep(16);
    }
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(700);
    const mTouch = await page.evaluate(`(() => { const hero = document.querySelector('#home'); return { y: Math.round(scrollY), p: +hero.style.getPropertyValue('--p'), pinTop: Math.round(document.querySelector('.hero__pin').getBoundingClientRect().top), filter: getComputedStyle(document.querySelector('.hero__portrait img')).filter }; })()`);
    check('Mobile hero scroll: finger swipe advances scroll and drives --p + saturation', mTouch.y > 80 && mTouch.p > 0.1 && Math.abs(mTouch.pinTop) <= 1 && mSatOf({ filter: mTouch.filter }) > 0.24 && mSatOf({ filter: mTouch.filter }) < 1.01, JSON.stringify({ y: mTouch.y, p: mTouch.p, pinTop: mTouch.pinTop, sat: mSatOf({ filter: mTouch.filter }) }));
    await instantScroll(page, 0);

    // screenshot menu open
    await page.evaluate(`document.querySelector('#burger').click()`);
    await sleep(600);
    const menuOpen = await page.evaluate(`(() => { const b = document.querySelector('#burger'), menu = document.querySelector('#menu'); return { expanded: b.getAttribute('aria-expanded'), label: b.getAttribute('aria-label'), open: menu.classList.contains('is-open'), ariaHidden: menu.getAttribute('aria-hidden'), inert: menu.hasAttribute('inert'), root: document.documentElement.classList.contains('menu-open'), htmlOverflow: getComputedStyle(document.documentElement).overflow, vis: +getComputedStyle(menu.querySelector('.menu__link')).opacity }; })()`);
    check('Mobile menu: opens with a11y state + scroll lock', menuOpen.expanded === 'true' && menuOpen.open && menuOpen.ariaHidden === 'false' && !menuOpen.inert && menuOpen.root && menuOpen.htmlOverflow === 'hidden', JSON.stringify(menuOpen));
    if (process.argv.includes('--shots')) await page.screenshot(process.argv[process.argv.indexOf('--shots') + 1] + '/m390-menu.png');
    // Escape closes + focus returns
    await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await sleep(450);
    const menuClosed = await page.evaluate(`(() => ({ expanded: document.querySelector('#burger').getAttribute('aria-expanded'), open: document.querySelector('#menu').classList.contains('is-open'), inert: document.querySelector('#menu').hasAttribute('inert'), focus: document.activeElement?.id, root: document.documentElement.classList.contains('menu-open'), htmlOverflow: getComputedStyle(document.documentElement).overflow }))()`);
    check('Mobile menu: Escape closes + refocuses burger + unlocks scroll', menuClosed.expanded === 'false' && !menuClosed.open && menuClosed.inert && menuClosed.focus === 'burger' && !menuClosed.root && menuClosed.htmlOverflow !== 'hidden', JSON.stringify(menuClosed));

    // open & click a nav link → closes and scrolls
    await page.evaluate(`document.querySelector('#burger').click()`);
    await sleep(500);
    await page.evaluate(`document.querySelector('.menu__link[href="#work"]').click()`);
    await sleep(2000);
    const afterLink = await page.evaluate(`(() => { const el = document.querySelector('#work'); const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')); return { y: Math.round(scrollY), target: Math.round(el.getBoundingClientRect().top + scrollY - nav - 18), open: document.querySelector('#menu').classList.contains('is-open'), expanded: document.querySelector('#burger').getAttribute('aria-expanded'), hash: location.hash }; })()`);
    check('Mobile menu: link closes menu and scrolls to #work', !afterLink.open && afterLink.expanded === 'false' && Math.abs(afterLink.y - afterLink.target) < 14, JSON.stringify(afterLink));

    // bottom spacing: totop must not cover footer legal text
    await instantScroll(page, await page.evaluate(`document.documentElement.scrollHeight`));
    await sleep(500);
    const overlap = await page.evaluate(`(() => { const tt = document.querySelector('#toTop').getBoundingClientRect(); const ps = [...document.querySelectorAll('.footer__legal p, .footer__legal span')].map(p => p.getBoundingClientRect()).filter(b => b.height > 0); const hit = ps.filter(b => !(b.right < tt.left || b.left > tt.right || b.bottom < tt.top || b.top > tt.bottom)); return { tt: [Math.round(tt.left), Math.round(tt.top)], hits: hit.map(b => [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]) }; })()`);
    check('Mobile: back-to-top does not cover footer legal text at page end', overlap.hits.length === 0, JSON.stringify(overlap));

    // quick interaction: filters usable on mobile
    await scrollToSel(page, '#work', -80);
    await sleep(400);
    await page.evaluate(`document.querySelector('.filter[data-filter="portfolio"]').click()`);
    await sleep(600);
    const mf = await page.evaluate(`[...document.querySelectorAll('#workGrid .project')].filter(c => !c.hidden).map(c => c.dataset.cat)`);
    check('Mobile: filters work', mf.length === 1 && mf[0] === 'portfolio', JSON.stringify(mf));

    // scroll-triggered content effects also run on mobile: stat counters + skill meters
    await scrollToSel(page, '.hero-stats', -80);
    await sleep(2100);
    const mStats = await page.evaluate(`[...document.querySelectorAll('.stat__num')].map(el => el.textContent.trim())`);
    check('Mobile scroll: stat counters finish at final values', JSON.stringify(mStats) === JSON.stringify(['3+', '50+', '100%', '24/7']), JSON.stringify(mStats));
    await scrollToSel(page, '#skills', -80);
    await sleep(500);
    await scrollToSel(page, '.meter-list:last-of-type', -260);
    await sleep(1900);
    const mMeters = await page.evaluate(`[...document.querySelectorAll('.meter')].map(m => ({ v: m.style.getPropertyValue('--v'), val: m.querySelector('.meter__val')?.textContent, data: m.dataset.value, in: m.classList.contains('is-in') }))`);
    check('Mobile scroll: skill meters reveal and animate to their data-value', mMeters.length >= 8 && mMeters.every((m) => m.in && m.val === m.data + '%' && Math.abs(parseFloat(m.v) - m.data / 100) < 0.01), JSON.stringify(mMeters.map((m) => m.val)));

    check('Mobile: no page errors', page.events.errors.length === 0, JSON.stringify(page.events.errors));
    check('Mobile: no failed requests', page.events.badResponses.length === 0 && page.events.failedRequests.length === 0, JSON.stringify({ bad: page.events.badResponses, failed: page.events.failedRequests }));
    cdp.send('Target.closeTarget', { targetId: page.targetId }).catch(() => {});
  }

  /* ============================ MOBILE + REDUCED MOTION 390×844 ============================ */
  {
    const page = await createPage(cdp, { width: 390, height: 844, mobile: true, reducedMotion: true });
    await page.goto(URL, { settle: 300 });
    const mrm = await page.evaluate(`(() => {
      const $ = (s) => document.querySelector(s), cs = (s) => getComputedStyle($(s));
      const hero = $('#home'), pin = $('.hero__pin');
      return {
        preloader: !!$('#preloader'), reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        heroH: hero.offsetHeight, stageH: $('.hero__stage').offsetHeight, pinPos: cs('.hero__pin').position,
        hasP: hero.style.getPropertyValue('--p'), copyOp: +cs('.hero__copy').opacity, copyPE: cs('.hero__copy').pointerEvents,
        copyBottom: Math.round($('.hero__copy').getBoundingClientRect().bottom), copyTop: Math.round($('.hero__copy').getBoundingClientRect().top),
        portraitT: cs('.hero__portrait').transform, imgFilter: cs('.hero__portrait img').filter, frontOp: +cs('.hero__giant--front').opacity, backOp: +cs('.hero__giant--back').opacity,
        shadeOp: +cs('.hero__shade').opacity, pinTop: Math.round(pin.getBoundingClientRect().top),
        cw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth,
        linesIn: [...document.querySelectorAll('.lines')].every(l => l.classList.contains('is-in')),
        revealIn: [...document.querySelectorAll('[data-reveal]')].every(l => l.classList.contains('is-in')),
      };
    })()`);
    check('Mobile reduced motion: preloader removed, hero unpinned at natural height', !mrm.preloader && mrm.reduced && mrm.pinPos === 'relative' && mrm.heroH === mrm.stageH && Math.abs(mrm.heroH - 844) <= 1, JSON.stringify({ pre: mrm.preloader, pin: mrm.pinPos, heroH: mrm.heroH, stageH: mrm.stageH }));
    check('Mobile reduced motion: hero shows the final composition in true colour', mrm.copyOp === 1 && mrm.copyPE === 'auto' && mrm.frontOp === 1 && mrm.backOp === 1 && !mrm.hasP && mrm.shadeOp === 1 && /saturate\(1\)/.test(mrm.imgFilter) && mrm.copyBottom <= 844 && mrm.copyTop >= 200 && mrm.copyTop < mrm.copyBottom, JSON.stringify({ copyOp: mrm.copyOp, front: mrm.frontOp, back: mrm.backOp, p: mrm.hasP, shade: mrm.shadeOp, copy: [mrm.copyTop, mrm.copyBottom] }));
    check('Mobile reduced motion: no overflow and content revealed statically', mrm.cw === mrm.sw && mrm.cw === 390 && mrm.linesIn && mrm.revealIn, JSON.stringify({ cw: mrm.cw, sw: mrm.sw, lines: mrm.linesIn, reveal: mrm.revealIn }));
    await instantScroll(page, 450);
    const mrmScroll = await page.evaluate(`({ p: document.querySelector('#home').style.getPropertyValue('--p'), cls: document.querySelector('#home').className, y: Math.round(scrollY) })`);
    check('Mobile reduced motion: scroll does not drive hero --p', mrmScroll.y > 0 && mrmScroll.p === '' && !/is-past|is-copy-gone/.test(mrmScroll.cls), JSON.stringify(mrmScroll));
    check('Mobile reduced motion: no page errors', page.events.errors.length === 0, JSON.stringify(page.events.errors));
    cdp.send('Target.closeTarget', { targetId: page.targetId }).catch(() => {});
  }

  /* ============================ LOADER 1440×900 ============================ */
  {
    const page = await createPage(cdp, { width: 1440, height: 900 });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.__plLog = []; window.__plMeta = null;
      document.addEventListener('DOMContentLoaded', () => {
        const step = () => {
          const p = document.querySelector('#preloader');
          if (!p) { window.__plLog.push({ gone: true, t: Math.round(performance.now()) }); return; }
          if (!window.__plMeta) {
            const cs = getComputedStyle(p);
            window.__plMeta = {
              chars: p.querySelectorAll('.pl__ch').length, words: p.querySelectorAll('.pl__word').length,
              ghosts: p.querySelectorAll('.pl__row--ghost').length, rails: p.querySelectorAll('.pl__rail').length,
              z: cs.zIndex, pos: cs.position, ariaHidden: p.getAttribute('aria-hidden'),
            };
          }
          const ghost = p.querySelector('.pl__row--ghost');
          window.__plLog.push({
            t: Math.round(performance.now()), load: +(p.style.getPropertyValue('--load') || 0),
            count: document.querySelector('#preloaderCount')?.textContent || '',
            status: document.querySelector('#preloaderStatus')?.textContent || '',
            cls: p.className, ghostOp: +getComputedStyle(ghost).opacity,
          });
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });` });
    await page.goto(URL, { waitPreloader: false, settle: 0 });
    await page.evaluate(`new Promise((resolve) => { const t0 = performance.now(); const tick = () => { if (!document.querySelector('#preloader') || performance.now() - t0 > 12000) resolve(true); else requestAnimationFrame(tick); }; tick(); })`);
    await sleep(150);
    const ld = await page.evaluate(`({ meta: window.__plMeta, log: window.__plLog, heroReady: document.querySelector('#home').classList.contains('is-ready'), preloader: !!document.querySelector('#preloader') })`);
    const live = ld.log.filter((r) => !r.gone);
    const seen = live.filter((r) => r.load > 0.02 && r.load < 0.985);
    const last = live[live.length - 1] || {};
    const doneIdx = live.findIndex((r) => /is-done/.test(r.cls));
    const fullIdx = live.findIndex((r) => /is-full/.test(r.cls));
    const doneSamples = live.filter((r) => /is-done/.test(r.cls));
    const countOk = live.every((r) => /^\d{3}$/.test(r.count) && Math.abs(parseInt(r.count, 10) - r.load * 100) <= 0.5001);
    const statuses = [...new Set(live.map((r) => r.status))];
    check('Loader: name + outline layers, 26 animated letter layers (13 solid + 13 outlined), fixed overlay', ld.meta && ld.meta.chars === 26 && ld.meta.words === 2 && ld.meta.ghosts === 2 && ld.meta.rails === 1 && ld.meta.pos === 'fixed' && ld.meta.z === '500' && ld.meta.ariaHidden === 'true', JSON.stringify(ld.meta));
    check('Loader: progress eases 0→1 with a live load counter and staged status copy', seen.length >= 2 && seen[0].load < seen[seen.length - 1].load && last.load === 1 && last.count === '100' && countOk && statuses.some((s) => /Waking up pixels/i.test(s)) && statuses.some((s) => /Welcome/i.test(s)) && statuses.length >= 3, `samples ${live.length}, mid ${seen.map((r) => r.load.toFixed(2)).join('/')}, statuses ${JSON.stringify(statuses)}`);
    check('Loader: completes to is-full, exits with is-done, then removes itself to start the hero', fullIdx >= 0 && doneIdx > fullIdx && ld.log[ld.log.length - 1].gone && ld.log.length - live.length === 1 && last.load === 1 && !ld.preloader && ld.heroReady, `full@${fullIdx} done@${doneIdx} frames ${ld.log.length}`);
    check('Loader: outlined ghost letters bow out during the exit and curtain panels lift last', doneSamples.length >= 2 && doneSamples[doneSamples.length - 1].ghostOp < 0.02 && ld.log[ld.log.length - 1].t - live[doneIdx].t >= 1200, `ghost op ${doneSamples.slice(0, 2).map((r) => r.ghostOp.toFixed(2)).join('→')}→${doneSamples[doneSamples.length - 1].ghostOp.toFixed(2)} | exit ${ld.log[ld.log.length - 1].t - live[doneIdx].t}ms`);
    check('Loader: no page errors during load sequence', page.events.errors.length === 0, JSON.stringify(page.events.errors));
    cdp.send('Target.closeTarget', { targetId: page.targetId }).catch(() => {});
  }

  /* ============================ REDUCED MOTION 1440×900 ============================ */
  {
    const page = await createPage(cdp, { width: 1440, height: 900, reducedMotion: true });
    await page.goto(URL, { settle: 300 });
    const rm = await page.evaluate(`(() => {
      const $ = (s) => document.querySelector(s), cs = (s) => getComputedStyle($(s));
      const hero = $('#home');
      return {
        preloader: !!$('#preloader'), reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        heroH: hero.offsetHeight, stageH: $('.hero__stage').offsetHeight, pinPos: cs('.hero__pin').position,
        hasP: hero.style.getPropertyValue('--p'), copyOp: +cs('.hero__copy').opacity, copyPos: cs('.hero__copy').position,
        portraitT: cs('.hero__portrait').transform, imgFilter: cs('.hero__portrait img').filter, frontOp: +cs('.hero__giant--front').opacity, backOp: +cs('.hero__giant--back').opacity,
        linesIn: [...document.querySelectorAll('.lines')].every(l => l.classList.contains('is-in')),
        revealIn: [...document.querySelectorAll('[data-reveal]')].every(l => l.classList.contains('is-in')),
        meters: [...document.querySelectorAll('.meter')].map(m => m.querySelector('.meter__val')?.textContent),
        stats: [...document.querySelectorAll('.stat__num')].map(el => el.textContent.trim()),
        scrollBehavior: cs('html').scrollBehavior,
      };
    })()`);
    check('Reduced motion: preloader removed, hero unpinned at natural height', !rm.preloader && rm.reduced && rm.pinPos === 'relative' && rm.heroH === rm.stageH, JSON.stringify({ pre: rm.preloader, pin: rm.pinPos, heroH: rm.heroH, stageH: rm.stageH }));
    check('Reduced motion: hero shows final composition', rm.copyOp === 1 && rm.copyPos === 'absolute' && rm.frontOp === 1 && rm.backOp === 1 && !rm.hasP, JSON.stringify({ copyOp: rm.copyOp, front: rm.frontOp, back: rm.backOp, p: rm.hasP }));
    check('Reduced motion: portrait shown in true colour', /saturate\(1\)/.test(rm.imgFilter), rm.imgFilter.slice(0, 80));
    check('Reduced motion: content revealed statically', rm.linesIn && rm.revealIn && rm.meters.every((v) => /%$/.test(v || '')) && JSON.stringify(rm.stats) === JSON.stringify(['3+', '50+', '100%', '24/7']), JSON.stringify({ meters: rm.meters, stats: rm.stats }));
    check('Reduced motion: smooth scrolling disabled', rm.scrollBehavior === 'auto', rm.scrollBehavior);
    // pin does not engage on scroll
    await instantScroll(page, 500);
    const rmPin = await page.evaluate(`({ p: document.querySelector('#home').style.getPropertyValue('--p'), cls: document.querySelector('#home').className })`);
    check('Reduced motion: scroll does not drive hero --p', rmPin.p === '' && !/is-past/.test(rmPin.cls), JSON.stringify(rmPin));
    check('Reduced motion: no page errors', page.events.errors.length === 0, JSON.stringify(page.events.errors));
    cdp.send('Target.closeTarget', { targetId: page.targetId }).catch(() => {});
  }

  cdp.close();
} finally {
  await chrome.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) { console.log('FAILED:', failed.map((f) => f.name).join(' | ')); process.exitCode = 1; }
