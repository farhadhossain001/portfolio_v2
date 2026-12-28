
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
