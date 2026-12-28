/* ==========================================================================
   Farhad Hossain — Portfolio
   main.js · interactions & motion (no dependencies)
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- helpers ---------- */
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const root = document.documentElement;
  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
  const raf = window.requestAnimationFrame.bind(window);

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const mqMobile = window.matchMedia('(max-width: 860px)');
  let reduced = mqReduce.matches;

  const scrollToEl = (el) => {
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  /* ---------- toast ---------- */
  const toastEl = $('#toast');
  let toastTimer = 0;
  const toast = (msg, ms = 2600) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), ms);
  };

  /* ---------- preloader ---------- */
  const preloader = $('#preloader');
  const preCount = $('#preloaderCount');
  const preStatus = $('#preloaderStatus');
  const startPreloader = () => new Promise((resolve) => {
    if (!preloader || reduced) {
      if (preloader) preloader.remove();
      resolve();
      return;
    }
    const duration = 1050;
    let start = 0;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const statusFor = (v) => (v < 0.3 ? 'Waking up pixels' : v < 0.62 ? 'Shaping the layout' : v < 1 ? 'Pouring the lime' : 'Welcome');
    let lastStatus = '';
    const tick = (now) => {
      if (!start) start = now;
      const p = clamp((now - start) / duration, 0, 1);
      const v = ease(p);
      preloader.style.setProperty('--load', v.toFixed(4));
      if (preCount) preCount.textContent = String(Math.round(v * 100)).padStart(3, '0');
      if (preStatus) {
        const s = statusFor(v);
        if (s !== lastStatus) { preStatus.textContent = s; lastStatus = s; }
      }
      if (p < 1) {
        raf(tick);
      } else {
        preloader.style.setProperty('--load', '1');
        if (preCount) preCount.textContent = '100';
        preloader.classList.add('is-full');
        window.setTimeout(() => {
          preloader.classList.add('is-done');
          window.setTimeout(() => {
            preloader.remove();
            resolve();
          }, 1520);
        }, 140);
      }
    };
    raf(tick);
  });

  /* ---------- scroll state: nav, progress, spy, back-to-top ---------- */
  const nav = $('#nav');
  const progressBar = $('#progressBar');
  const toTop = $('#toTop');
  const navLinks = $$('.nav__link');
  const spySections = navLinks
    .map((a) => $(a.getAttribute('href')))
    .filter(Boolean);

  let lastScrollY = window.scrollY || 0;
  let scrollTicking = false;
  let spyTicking = false;

  const updateSpy = () => {
    const probe = window.scrollY + (parseInt(getComputedStyle(root).getPropertyValue('--nav-h'), 10) || 78) + 130;
    let current = '';
    spySections.forEach((sec) => {
      if (sec.offsetTop <= probe) current = '#' + sec.id;
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6) {
      current = '#' + spySections[spySections.length - 1].id;
    }
    navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === current));
  };

  const onScrollFrame = () => {
    scrollTicking = false;
    const y = Math.max(0, window.scrollY || 0);
    const docH = document.documentElement.scrollHeight - window.innerHeight;

    if (progressBar) progressBar.style.transform = `scaleX(${docH > 0 ? clamp(y / docH, 0, 1) : 0})`;
    if (nav) {
      nav.classList.toggle('is-scrolled', y > 24);
      const menuOpen = root.classList.contains('menu-open');
      if (!menuOpen && y > 260 && y > lastScrollY + 5) nav.classList.add('is-hidden');
      else if (y < lastScrollY - 5 || y < 120 || menuOpen) nav.classList.remove('is-hidden');
    }
    if (toTop) toTop.classList.toggle('is-visible', y > 640);
    lastScrollY = y;
  };

  const onScroll = () => {
    if (!scrollTicking) {
      scrollTicking = true;
      raf(onScrollFrame);
    }
    if (!spyTicking) {
      spyTicking = true;
      raf(() => {
        spyTicking = false;
        updateSpy();
      });
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  onScrollFrame();
  updateSpy();

  if (toTop) {
    toTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      const brand = $('.brand');
      if (brand) brand.focus({ preventScroll: true });
    });
  }

  /* ---------- mobile menu ---------- */
  const burger = $('#burger');
  const menu = $('#menu');
  let menuOpen = false;

  const setMenu = (open) => {
    if (!burger || !menu) return;
    menuOpen = open;
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.classList.toggle('is-open', open);
    menu.setAttribute('aria-hidden', String(!open));
    root.classList.toggle('menu-open', open);
    if (open) menu.removeAttribute('inert');
    else menu.setAttribute('inert', '');
  };

  if (burger && menu) {
    setMenu(false);
    burger.addEventListener('click', () => setMenu(!menuOpen));
    $$('.menu__link, .menu__foot a', menu).forEach((a) => {
      a.addEventListener('click', () => {
        setMenu(false);
        // anchor default handles scrolling; if the target id exists, scroll smoothly
        const href = a.getAttribute('href') || '';
        if (href.startsWith('#') && href.length > 1 && document.querySelector(href)) {
          // let the browser update the hash, then nudge smooth scroll after unlock
          window.setTimeout(() => {
            const target = document.querySelector(href);
            if (target) scrollToEl(target);
          }, 30);
        }
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) {
        setMenu(false);
        burger.focus({ preventScroll: true });
      }
    });
    // close the menu if the viewport grows into desktop layout
    const onMq = () => { if (!mqMobile.matches && menuOpen) setMenu(false); };
    if (mqMobile.addEventListener) mqMobile.addEventListener('change', onMq);
  }

  /* ---------- custom cursor ---------- */
  const cursor = $('#cursor');
  const cursorRing = $('#cursorRing');
  const cursorDot = $('#cursorDot');
  const cursorLabel = $('#cursorLabel');
  let cursorReady = false;

  const hasFinePointer = () => mqFine.matches && !('ontouchstart' in window && navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches);

  const initCursor = () => {
    if (!cursor || !cursorRing || !cursorDot) return;
    if (!mqFine.matches) return;
    root.classList.add('has-cursor');
    cursorReady = true;

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let rx = mx;
    let ry = my;
    let dx = mx;
    let dy = my;

    const labelFor = (target) => {
      const view = target.closest('[data-cursor]');
      if (view) return { mode: 'view', label: view.getAttribute('data-cursor') || 'View' };
      if (target.closest('a, button, [role="tab"], input, textarea, select, label')) return { mode: 'link', label: '' };
      return { mode: 'default', label: '' };
    };

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      mx = e.clientX;
      my = e.clientY;
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const info = labelFor(target);
      cursor.classList.toggle('is-link', info.mode === 'link');
      cursor.classList.toggle('is-view', info.mode === 'view');
      if (cursorLabel) cursorLabel.textContent = info.mode === 'view' ? info.label : cursorLabel.textContent;
    }, { passive: true });
    window.addEventListener('pointerdown', () => cursor.classList.add('is-down'), { passive: true });
    window.addEventListener('pointerup', () => cursor.classList.remove('is-down'), { passive: true });
    document.addEventListener('pointerleave', () => cursor.classList.add('is-hidden'));
    document.addEventListener('pointerenter', () => cursor.classList.remove('is-hidden'));
    window.addEventListener('blur', () => cursor.classList.add('is-hidden'));

    const loop = () => {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      dx += (mx - dx) * 0.85;
      dy += (my - dy) * 0.85;
      cursorRing.style.transform = `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0)`;
      cursorDot.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
      raf(loop);
    };
    raf(loop);

    // hide the native cursor only while the custom cursor is over our page
    document.addEventListener('mouseleave', () => root.classList.remove('has-cursor'));
    document.addEventListener('mouseenter', () => { if (cursorReady) root.classList.add('has-cursor'); });
  };

  /* ---------- magnetic elements ---------- */
  const initMagnets = () => {
    if (!mqFine.matches || reduced) return;
    $$('.magnetic').forEach((el) => {
      const strength = el.dataset.magnet || 0.22;
      const bubble = el.hasAttribute('data-bubble');
      let bounds = null;
      let rafId = 0;

      // place the bubble fill's origin at the pointer (relative to the live, pulled box)
      const paintBubble = (e) => {
        if (!bubble) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
        el.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
      };

      const move = (e) => {
        if (!bounds) bounds = el.getBoundingClientRect();
        const x = e.clientX - bounds.left - bounds.width / 2;
        const y = e.clientY - bounds.top - bounds.height / 2;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = raf(() => {
          el.style.transform = `translate3d(${(x * strength).toFixed(1)}px, ${(y * strength).toFixed(1)}px, 0)`;
          paintBubble(e);
        });
      };
      el.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch') return;
        bounds = el.getBoundingClientRect();
        paintBubble(e);
      });
      el.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        move(e);
      });
      el.addEventListener('pointerleave', () => {
        if (rafId) cancelAnimationFrame(rafId);
        el.style.transform = '';
        bounds = null;
      });
    });
  };

  /* ---------- project media tilt + hero glow follow ---------- */
  const initTilt = () => {
    if (!mqFine.matches || reduced) return;
    $$('.project__media').forEach((media) => {
      const frame = $('.project__frame', media);
      if (!frame) return;
      let bounds = null;
      let rafId = 0;

      media.addEventListener('pointerenter', () => { bounds = media.getBoundingClientRect(); });
      media.addEventListener('pointermove', (e) => {
        if (!bounds) return;
        const px = (e.clientX - bounds.left) / bounds.width - 0.5;
        const py = (e.clientY - bounds.top) / bounds.height - 0.5;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = raf(() => {
          frame.style.transform = `perspective(1100px) rotateX(${(-py * 5).toFixed(2)}deg) rotateY(${(px * 7).toFixed(2)}deg) scale(1.012)`;
        });
      });
      media.addEventListener('pointerleave', () => {
        if (rafId) cancelAnimationFrame(rafId);
        frame.style.transform = '';
        bounds = null;
      });
    });
  };

  /* ---------- hero: pinned stage scroll progress (--p: 0 → 1) ---------- */
  const hero = $('#home');
  const initHero = () => {
    if (!hero) return;
    let ticking = false;
    let pinned = false;
    const pinEl = hero.querySelector('.hero__pin');
    // pinned scroll choreography runs on every viewport (incl. mobile); only reduced motion opts out
    const wantsPin = () => !reduced;

    const paint = () => {
      ticking = false;
      if (!pinned) return;
      const top = hero.getBoundingClientRect().top + window.scrollY;
      // on mobile the sticky stage is 100svh, so derive the range from it (stable when the URL bar hides)
      const view = mqMobile.matches && pinEl ? pinEl.offsetHeight : window.innerHeight;
      const range = Math.max(1, hero.offsetHeight - view);
      const p = clamp((window.scrollY - top) / range, 0, 1);
      hero.style.setProperty('--p', p.toFixed(4));
      hero.classList.toggle('is-past', p > 0.985);
      hero.classList.toggle('is-copy-gone', p > 0.42);
    };
    const schedule = () => {
      if (!ticking) {
        ticking = true;
        raf(paint);
      }
    };
    const sync = () => {
      const next = wantsPin();
      if (next === pinned) return;
      pinned = next;
      if (!pinned) {
        hero.style.removeProperty('--p');
        hero.classList.remove('is-past');
        hero.classList.remove('is-copy-gone');
        ticking = false;
      } else {
        schedule();
      }
    };

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', () => { sync(); schedule(); }, { passive: true });
    [mqMobile, mqReduce].forEach((mq) => {
      const onChange = () => { sync(); schedule(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    });
    sync();
  };

  /* ---------- reveal on scroll ---------- */
  const revealEls = $$('[data-reveal], .lines, .meter, .step');
  const initReveal = () => {
    if (!('IntersectionObserver' in window) || reduced) {
      revealEls.forEach((el) => el.classList.add('is-in'));
      $$('.meter').forEach((m) => {
        m.style.setProperty('--v', (parseInt(m.dataset.value || '0', 10) / 100).toFixed(2));
        const val = $('.meter__val', m);
        if (val) val.textContent = `${parseInt(m.dataset.value || '0', 10)}%`;
      });
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add('is-in');
        if (el.classList.contains('meter')) {
          const value = clamp(parseInt(el.dataset.value || '0', 10), 0, 100);
          el.style.setProperty('--v', (value / 100).toFixed(2));
          animateCount($('.meter__val', el), value, `${value}%`, 1200);
        }
        io.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    // stagger meters inside each skill group for a cascading fill
    $$('.meter-list').forEach((list) => {
      $$('.meter', list).forEach((m, i) => m.style.setProperty('--md', `${i * 90}ms`));
    });
    revealEls.forEach((el) => io.observe(el));
  };

  const animateCount = (el, to, format, duration = 1400) => {
    if (!el) return;
    if (reduced) { el.textContent = format; return; }
    const start = performance.now();
    const step = (now) => {
      const p = clamp((now - start) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = Math.round(to * eased);
      el.textContent = format.replace(/\d+/, String(v));
      if (p < 1) raf(step);
    };
    raf(step);
  };

  /* ---------- stat counters ---------- */
  const initStats = () => {
    const nums = $$('.stat__num[data-count]');
    if (!nums.length) return;
    const paint = (el, value, suffix) => {
      el.textContent = `${value}${suffix}`;
    };
    nums.forEach((el) => {
      const suffix = el.dataset.suffix || '';
      const to = parseInt(el.dataset.count || '0', 10);
      el.innerHTML = `0<i>${suffix}</i>`;
      el.setAttribute('aria-label', `${to}${suffix}`);
    });
    if (reduced || !('IntersectionObserver' in window)) {
      nums.forEach((el) => paint(el, parseInt(el.dataset.count || '0', 10), el.dataset.suffix || ''));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const suffix = el.dataset.suffix || '';
        const to = parseInt(el.dataset.count || '0', 10);
        const t0 = performance.now();
        const tick = (now) => {
          const p = clamp((now - t0) / 1500, 0, 1);
          const eased = 1 - Math.pow(1 - p, 4);
          el.innerHTML = `${Math.round(to * eased)}<i>${suffix}</i>`;
          if (p < 1) raf(tick);
        };
        raf(tick);
        io.unobserve(el);
      });
    }, { threshold: 0.4 });
    nums.forEach((el) => io.observe(el));
  };

  /* ---------- work filters ---------- */
  const initFilters = () => {
    const filterBtns = $$('.filter');
    const grid = $('#workGrid');
    if (!grid || !filterBtns.length) return;
    const cards = $$('.project', grid);

    const apply = (f) => {
      grid.classList.add('is-swapping');
      window.setTimeout(() => {
        let shown = 0;
        cards.forEach((card) => {
          const match = f === 'all' || card.dataset.cat === f;
          card.hidden = !match;
          card.classList.remove('is-enter');
          if (match) {
            card.style.setProperty('--i', String(shown));
            // force reflow so the enter animation restarts
            void card.offsetWidth;
            card.classList.add('is-enter');
            shown += 1;
          }
        });
        grid.classList.remove('is-swapping');
      }, reduced ? 0 : 210);
    };

    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('is-active')) return;
        filterBtns.forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');
        apply(btn.dataset.filter || 'all');
      });
    });
  };

  /* ---------- clock (Asia/Dhaka) ---------- */
  const initClock = () => {
    const localEl = $('#localTime');
    const footEl = $('#footerClock');
    if (!localEl && !footEl) return;
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const fmtSec = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const paint = () => {
      const now = new Date();
      if (localEl) localEl.textContent = fmt.format(now);
      if (footEl) footEl.textContent = fmtSec.format(now);
    };
    paint();
    window.setInterval(paint, 1000);
  };

  /* ---------- year ---------- */
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- contact form (mailto handoff + validation) ---------- */
  const initContact = () => {
    const form = $('#contactForm');
    const sent = $('#contactSent');
    if (!form || !sent) return;
    const fields = {
      name: { el: $('#cfName'), err: $('#cfNameErr'), label: 'Please tell me your name.' },
      email: { el: $('#cfEmail'), err: $('#cfEmailErr'), label: 'Please enter a valid email address.' },
      message: { el: $('#cfMsg'), err: $('#cfMsgErr'), label: 'Add a sentence or two about the project.' },
    };
    const setError = (key, msg) => {
      const f = fields[key];
      if (!f) return;
      const wrap = f.el.closest('.field');
      if (wrap) wrap.classList.toggle('is-error', Boolean(msg));
      f.el.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (f.err) f.err.textContent = msg || '';
    };
    const validateField = (key) => {
      const f = fields[key];
      if (!f) return true;
      const v = f.el.value.trim();
      if (key === 'name') {
        if (v.length < 2) { setError(key, f.label); return false; }
      } else if (key === 'email') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { setError(key, f.label); return false; }
      } else if (key === 'message') {
        if (v.length < 10) { setError(key, f.label); return false; }
      }
      setError(key, '');
      return true;
    };

    Object.keys(fields).forEach((key) => {
      const el = fields[key].el;
      if (!el) return;
      el.addEventListener('blur', () => { if (el.value.trim()) validateField(key); });
      el.addEventListener('input', () => { if (el.closest('.field')?.classList.contains('is-error')) validateField(key); });
    });

    let lastMessage = '';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let ok = true;
      Object.keys(fields).forEach((key) => { if (!validateField(key)) ok = false; });
      if (!ok) {
        const firstBad = Object.keys(fields).map((k) => fields[k].el).find((el) => el.closest('.field')?.classList.contains('is-error'));
        if (firstBad) firstBad.focus();
        return;
      }
      const name = fields.name.el.value.trim();
      const email = fields.email.el.value.trim();
      const message = fields.message.el.value.trim();
      const topic = ($('#cfTopic')?.value) || 'General enquiry';
      const subject = encodeURIComponent(`Project enquiry: ${topic} — ${name}`);
      const body = encodeURIComponent(`Hi Farhad,\n\n${message}\n\n— ${name}\n${email}`);
      lastMessage = `To: hossainfarhad491@gmail.com\nSubject: Project enquiry: ${topic} — ${name}\n\nHi Farhad,\n\n${message}\n\n— ${name}\n${email}`;
      const mailto = `mailto:hossainfarhad491@gmail.com?subject=${subject}&body=${body}`;

      const preview = $('#contactPreview');
      const openLink = $('#contactMailto');
      if (preview) preview.textContent = lastMessage;
      if (openLink) openLink.setAttribute('href', mailto);

      form.hidden = true;
      sent.hidden = false;
      sent.setAttribute('tabindex', '-1');
      sent.focus({ preventScroll: true });
      sent.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });

      // hand off to the visitor's mail client without navigating this tab
      const a = document.createElement('a');
      a.href = mailto;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    });

    const editBtn = $('#contactEdit');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        sent.hidden = true;
        form.hidden = false;
        fields.name.el.focus({ preventScroll: true });
      });
    }
    const copyBtn = $('#contactCopy');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(lastMessage);
          } else {
            const ta = document.createElement('textarea');
            ta.value = lastMessage;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          toast('Message copied to clipboard');
        } catch (err) {
          toast('Could not copy — select the text above instead');
        }
      });
    }
  };

  /* ---------- smooth anchor handling with fixed header ---------- */
  const initAnchors = () => {
    document.addEventListener('click', (e) => {
      const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
      if (!link) return;
      const href = link.getAttribute('href');
      if (!href || href === '#') return;
      const target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      if (root.classList.contains('menu-open')) setMenu(false);
      const go = () => scrollToEl(target);
      window.setTimeout(go, root.classList.contains('menu-open') ? 0 : 0);
      history.replaceState(null, '', href);
    });
  };

  /* ---------- reduced-motion live switch ---------- */
  if (mqReduce.addEventListener) {
    mqReduce.addEventListener('change', (e) => { reduced = e.matches; if (reduced) $$('.lines, .meter, [data-reveal], .step').forEach((el) => el.classList.add('is-in')); });
  }

  /* ---------- boot ---------- */
  const boot = () => {
    const run = () => {
      initCursor();
      initMagnets();
      initTilt();
      initHero();
      if (hero) hero.classList.add('is-ready');
      initReveal();
      initStats();
      initFilters();
      initClock();
      initContact();
      initAnchors();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        startPreloader().then(run);
      });
    } else {
      startPreloader().then(run);
    }
  };
  boot();
})();
