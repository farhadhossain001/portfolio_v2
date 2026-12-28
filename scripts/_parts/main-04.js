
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
